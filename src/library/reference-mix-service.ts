import {
  ConfiguredReferenceModel, ReferenceGenerationError, ReferenceGenerationOptions, ReferenceGenerationPrincipal,
} from './reference-generation-service';
import { ReferenceOllamaOptions, createReferenceOllamaProvider } from './reference-ollama-provider';
import {
  FOUR_REFERENCE_CORE_IDS, FourCoreId, copyReferenceValue, fourCoreInstructions, referenceObject,
} from './four-core-reference';
import {
  REFERENCE_MIX_TOPOLOGIES, ReferenceMixAdmission, ReferenceMixTopology, createReferenceMixSession, referenceMixOutputSchema,
} from './reference-mix-runtime';
import { ReferenceJson } from './reference-session-port';

export interface ReferenceMixAccess {
  roleIds: readonly string[];
  allowedRegionIds: readonly string[];
  // Trusted current region, NOT coordinates/region IDs submitted by the player/model.
  regionId: string | null;
}
export interface ReferenceMixServiceOptions extends ReferenceGenerationOptions {
  admitMixAccess(principal: ReferenceGenerationPrincipal, signal: AbortSignal): Promise<ReferenceMixAccess>;
}
type Mix = ReturnType<typeof createReferenceMixSession>;
interface Slot {
  mix: Mix; plan: ReferenceJson; admission: ReferenceMixAdmission; accessKey: string;
  principal: ReferenceGenerationPrincipal; expiresAt: number; busy: boolean; commands: Set<string>;
}
const validId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(value);
const same = (a: ReferenceGenerationPrincipal, b: ReferenceGenerationPrincipal) => a.userId === b.userId && a.authVersion === b.authVersion;
function labels(value: readonly string[]): string[] {
  if (!Array.isArray(value) || value.length > 8 || !value.every(validId) || new Set(value).size !== value.length) throw new Error('reference-mix-access-labels');
  return [...value].sort();
}
function accessKey(value: ReferenceMixAccess): string { return JSON.stringify([value.roleIds, value.allowedRegionIds]); }

export function createReferenceMixGenerationService(options: ReferenceMixServiceOptions) {
  if (!options.model || typeof options.model.name !== 'string' || !options.model.name.trim()
    || options.model.name.length > 128 || !/^[a-f0-9]{64}$/.test(options.model.artifactSha256)
    || options.model.execution !== 'local-only') throw new Error('reference-mix-model-configuration');
  const model: Readonly<ConfiguredReferenceModel> = Object.freeze({ ...options.model });
  const authorize = options.authorize, infer = options.infer, admitModel = options.admitModel;
  const admitAccess = options.admitMixAccess, crypto = options.crypto;
  const sessions = new Map<string, Slot>(), attempts = new Map<string, number>();
  const operations = new Set<AbortController>();
  let busy = false, disposed = false;
  function live(signal: AbortSignal) {
    if (disposed) throw new ReferenceGenerationError(503, 'reference-mix-service-closed');
    if (signal.aborted) throw new ReferenceGenerationError(408, 'reference-mix-operation-cancelled');
  }
  function drop(id: string, slot: Slot) { if (sessions.get(id) === slot) sessions.delete(id); slot.mix.close(); }
  function prune() {
    const now = Date.now();
    for (const [id, slot] of sessions) if (slot.expiresAt <= now) drop(id, slot);
    for (const [key, until] of attempts) if (until <= now) attempts.delete(key);
  }
  function newId(): string {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    if (sessions.has(id)) throw new ReferenceGenerationError(503, 'reference-mix-session-collision');
    return id;
  }
  async function operation<T>(parent: AbortSignal, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController(), abort = () => controller.abort();
    parent.addEventListener('abort', abort, { once: true });
    if (parent.aborted) controller.abort();
    const timer = setTimeout(abort, 90000); operations.add(controller);
    try { live(controller.signal); return await run(controller.signal); }
    catch (error) { live(controller.signal); if (error instanceof ReferenceGenerationError) throw error; throw new ReferenceGenerationError(503, 'reference-mix-operation-failed'); }
    finally { operations.delete(controller); clearTimeout(timer); parent.removeEventListener('abort', abort); }
  }
  async function principal(actor: unknown, signal: AbortSignal): Promise<ReferenceGenerationPrincipal> {
    live(signal); const value = await authorize(actor, signal); live(signal);
    if (!value || value.active !== true || !validId(value.userId)
      || typeof value.authVersion !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(value.authVersion)) {
      throw new ReferenceGenerationError(401, 'reference-mix-account-unavailable');
    }
    return { userId: value.userId, authVersion: value.authVersion, active: true };
  }
  async function currentAccess(user: ReferenceGenerationPrincipal, signal: AbortSignal): Promise<ReferenceMixAccess> {
    live(signal); const raw = await admitAccess(user, signal); live(signal);
    const roleIds = labels(raw.roleIds), allowedRegionIds = labels(raw.allowedRegionIds);
    if (raw.regionId !== null && !allowedRegionIds.includes(raw.regionId)) throw new ReferenceGenerationError(403, 'reference-mix-region-unavailable');
    return { roleIds, allowedRegionIds, regionId: raw.regionId };
  }
  async function requireModel(signal: AbortSignal) {
    live(signal); if (!await admitModel(model, signal)) throw new ReferenceGenerationError(503, 'reference-mix-model-not-admitted'); live(signal);
  }
  function reply(id: string, slot: Slot, accepted: boolean, events: Array<{ id: string; amount: number }> = []) {
    return { sessionId: id, expiresAt: slot.expiresAt, accepted, events, snapshot: slot.mix.snapshot(), execution: 'isolated-reference-only' as const, rewardsGranted: false as const };
  }
  async function access<T>(actor: unknown, id: string, parent: AbortSignal,
    run: (slot: Slot, current: ReferenceMixAccess, signal: AbortSignal) => T): Promise<T> {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new ReferenceGenerationError(404, 'reference-mix-session-unavailable');
    prune(); const slot = sessions.get(id);
    if (!slot) throw new ReferenceGenerationError(404, 'reference-mix-session-unavailable');
    if (slot.busy) throw new ReferenceGenerationError(409, 'reference-mix-session-busy');
    slot.busy = true;
    try { return await operation(parent, async signal => {
      const user = await principal(actor, signal);
      if (user.userId !== slot.principal.userId) throw new ReferenceGenerationError(404, 'reference-mix-session-unavailable');
      if (!same(user, slot.principal)) { drop(id, slot); throw new ReferenceGenerationError(401, 'reference-mix-authorization-changed'); }
      const current = await currentAccess(user, signal);
      const latest = await principal(actor, signal);
      if (!same(latest, user) || accessKey(current) !== slot.accessKey) { drop(id, slot); throw new ReferenceGenerationError(401, 'reference-mix-access-changed'); }
      if (sessions.get(id) !== slot || slot.expiresAt <= Date.now()) { drop(id, slot); throw new ReferenceGenerationError(404, 'reference-mix-session-unavailable'); }
      live(signal); return run(slot, current, signal);
    }); } finally { slot.busy = false; }
  }
  function claim(slot: Slot, commandId: string) {
    if (!validId(commandId) || slot.commands.has(commandId)) throw new ReferenceGenerationError(409, 'reference-mix-command-already-attempted-or-invalid');
    if (slot.commands.size >= 512) throw new ReferenceGenerationError(429, 'reference-mix-command-capacity');
    slot.commands.add(commandId);
  }

  return {
    async generate(actor: unknown, raw: unknown, parent: AbortSignal) {
      if (busy) throw new ReferenceGenerationError(409, 'reference-mix-generation-busy');
      busy = true;
      try { return await operation(parent, async signal => {
        prune();
        if (sessions.size >= 32 || attempts.size >= 128) throw new ReferenceGenerationError(429, 'reference-mix-generation-capacity');
        let request: Record<string, unknown>;
        try { request = referenceObject(copyReferenceValue(raw), ['schema', 'requestId', 'coreIds', 'topology', 'text', 'seed']); }
        catch { throw new ReferenceGenerationError(400, 'reference-mix-request'); }
        if (request.schema !== 'playmind-reference-mix-request-v1' || !validId(request.requestId)
          || !Array.isArray(request.coreIds) || request.coreIds.length < 2 || request.coreIds.length > 3
          || new Set(request.coreIds).size !== request.coreIds.length
          || !request.coreIds.every(core => FOUR_REFERENCE_CORE_IDS.includes(core as FourCoreId))
          || !REFERENCE_MIX_TOPOLOGIES.includes(request.topology as ReferenceMixTopology)
          || typeof request.text !== 'string' || !request.text.trim() || request.text.length > 1024
          || typeof request.seed !== 'string' || !request.seed.trim() || request.seed.length > 128
          || /\u0000/.test(request.text + request.seed)) throw new ReferenceGenerationError(400, 'reference-mix-request');
        const user = await principal(actor, signal), initialAccess = await currentAccess(user, signal);
        const admission: ReferenceMixAdmission = {
          coreIds: [...request.coreIds] as FourCoreId[], topology: request.topology as ReferenceMixTopology,
          roleIds: initialAccess.roleIds, regionIds: initialAccess.allowedRegionIds,
        };
        if (admission.topology === 'roles' && !admission.roleIds.length
          || admission.topology === 'spatial' && admission.regionIds.length < admission.coreIds.length) {
          throw new ReferenceGenerationError(403, 'reference-mix-capability-unavailable');
        }
        const attempt = JSON.stringify([user.userId, user.authVersion, request.requestId]);
        if (attempts.has(attempt)) throw new ReferenceGenerationError(409, 'reference-mix-request-already-attempted');
        attempts.set(attempt, Date.now() + 600000);
        await requireModel(signal);
        if (!same(user, await principal(actor, signal))) throw new ReferenceGenerationError(401, 'reference-mix-authorization-changed');
        const instructions = 'Return one JSON object matching the supplied Mix schema, no code/tools/URLs/rewards. '
          + 'Every requested core must appear once; order lists every part ID. Do not invent roles/regions. '
          + 'Non-economic economy is null; non-role roles and non-spatial regions are empty arrays. '
          + 'Economic order must be affordable from initial resources plus earlier win yields; costs are actual unlock gates. '
          + 'Embedded enters pause the parent; meta requires explicit advance; layered is independent parallel boards. '
          + admission.coreIds.map(core => core + ': ' + fourCoreInstructions(core)).join('\n');
        const output = await infer({ model, coreId: admission.coreIds[0], instructions,
          input: { text: request.text, seed: request.seed }, outputSchema: referenceMixOutputSchema(admission) }, signal);
        live(signal); await requireModel(signal);
        if (!same(user, await principal(actor, signal))) throw new ReferenceGenerationError(401, 'reference-mix-authorization-changed');
        const after = await currentAccess(user, signal);
        if (accessKey(after) !== accessKey(initialAccess)) throw new ReferenceGenerationError(401, 'reference-mix-access-changed');
        if (typeof output !== 'string' || output.length > 16384 || new TextEncoder().encode(output).byteLength > 16384) throw new ReferenceGenerationError(422, 'reference-mix-output-limit');
        let plan: ReferenceJson;
        try { plan = copyReferenceValue(JSON.parse(output)); } catch { throw new ReferenceGenerationError(422, 'reference-mix-output-json'); }
        const id = newId(); let mix: Mix;
        try { mix = createReferenceMixSession(plan, { ...admission, sessionId: id }); }
        catch { throw new ReferenceGenerationError(422, 'reference-mix-plan-rejected'); }
        let committed = false;
        try {
          const latest = await principal(actor, signal), latestAccess = await currentAccess(latest, signal);
          if (!same(user, latest) || accessKey(latestAccess) !== accessKey(initialAccess)) throw new ReferenceGenerationError(401, 'reference-mix-access-changed');
          live(signal);
          const slot: Slot = { mix, plan, admission, accessKey: accessKey(latestAccess), principal: latest,
            expiresAt: Date.now() + 600000, busy: false, commands: new Set() };
          const result = reply(id, slot, true); sessions.set(id, slot); committed = true; return result;
        } finally { if (!committed) mix.close(); }
      }); } finally { busy = false; }
    },
    snapshot(actor: unknown, id: string, signal: AbortSignal) { return access(actor, id, signal, slot => reply(id, slot, false)); },
    dispatch(actor: unknown, id: string, commandId: string, action: unknown, signal: AbortSignal) {
      const copied = copyReferenceValue(action);
      return access(actor, id, signal, (slot, current) => {
        claim(slot, commandId);
        const result = slot.mix.dispatch(commandId, copied, { actorId: slot.principal.userId, roleIds: current.roleIds, regionId: current.regionId });
        return reply(id, slot, result.accepted, result.events);
      });
    },
    pause(actor: unknown, id: string, commandId: string, paused: boolean, signal: AbortSignal) {
      return access(actor, id, signal, slot => { claim(slot, commandId); const result = slot.mix.pause(commandId, paused); return reply(id, slot, result.accepted, result.events); });
    },
    restart(actor: unknown, id: string, commandId: string, signal: AbortSignal) {
      return access(actor, id, signal, (slot, _current, activeSignal) => {
        claim(slot, commandId); const nextId = newId();
        const mix = createReferenceMixSession(slot.plan, { ...slot.admission, sessionId: nextId });
        let committed = false;
        try {
          live(activeSignal);
          const next: Slot = { ...slot, mix, commands: new Set(), busy: false };
          const result = reply(nextId, next, true); sessions.set(nextId, next); drop(id, slot); committed = true; return result;
        } finally { if (!committed) mix.close(); }
      });
    },
    close(actor: unknown, id: string, signal: AbortSignal) { return access(actor, id, signal, slot => { drop(id, slot); }); },
    dispose() {
      if (disposed) return; disposed = true;
      for (const controller of operations) controller.abort();
      for (const [id, slot] of sessions) drop(id, slot);
      attempts.clear();
    },
  };
}

export function createOllamaReferenceMixGenerationService(
  options: ReferenceOllamaOptions & Pick<ReferenceMixServiceOptions, 'crypto' | 'authorize' | 'admitMixAccess'>,
) {
  const provider = createReferenceOllamaProvider(options);
  return createReferenceMixGenerationService({ ...provider, crypto: options.crypto, authorize: options.authorize, admitMixAccess: options.admitMixAccess });
}
