import { createHash } from 'node:crypto';
import {
  PlayMindLibraryMixSession, LIBRARY_MIX_TOPOLOGIES, libraryIdentity, libraryJson,
  type LibraryJson, type LibraryMixCommand, type LibraryMixPolicy,
  type LibraryMixTopology, type LibraryNativeSessionPort,
} from './mix-session';

export interface PlayMindRuntimeBinding {
  coreId: string;
  id: string;
  gameType: string;
  title: string;
  inputModel: string;
  sessionModel: string;
}
export interface PlayMindRuntimeContract {
  id: string;
  runtimeVersion: string;
  apkSha256: string;
  capabilitySnapshotId: string;
  actionDigest: string;
  rulesDigest: string;
  uiDigest: string;
  outcomeDigest: string;
  supportsTopologies: readonly LibraryMixTopology[];
}
export interface PlayMindCompiledLibraryPart { definition: LibraryJson; definitionDigest: string }
/** Host-owned functions only. Never create these from model/player JSON. */
export interface PlayMindRuntimePort {
  readonly contract: PlayMindRuntimeContract;
  compile(definition: LibraryJson, signal: AbortSignal): Promise<PlayMindCompiledLibraryPart>;
  open(part: PlayMindCompiledLibraryPart, signal: AbortSignal): Promise<LibraryNativeSessionPort>;
}
export interface PlayMindLibraryActor { principalId: string; actorId: string; authorizationVersion: string }
export interface PlayMindLibraryCoordinatorOptions {
  bindings: readonly PlayMindRuntimeBinding[];
  /** Must bind the exact registered gameType; no runner/board/atomic substitution. */
  bindNative(binding: Readonly<PlayMindRuntimeBinding>): PlayMindRuntimePort | null;
  authorize(context: unknown, signal: AbortSignal): Promise<PlayMindLibraryActor>;
  admit(binding: Readonly<PlayMindRuntimeBinding>, contract: Readonly<PlayMindRuntimeContract>,
    phase: 'before-model' | 'after-model' | 'before-open' | 'before-action' | 'after-action', signal: AbortSignal): Promise<void>;
  generate(input: LibraryJson, signal: AbortSignal): Promise<unknown>;
  /** Trusted local resource/event/actor policy, never a model-authored grant. */
  mixPolicy(bindings: readonly PlayMindRuntimeBinding[], actor: PlayMindLibraryActor, topology: LibraryMixTopology): LibraryMixPolicy;
}
export interface PlayMindLibraryRuntimeRequest {
  schema: 'playmind-library-runtime-request-v1';
  requestId: string;
  coreIds: string[];
  topology: LibraryMixTopology;
  randomSeed: string;
  intent: string;
}
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const sameActor = (a: PlayMindLibraryActor, b: PlayMindLibraryActor) =>
  a.principalId === b.principalId && a.actorId === b.actorId && a.authorizationVersion === b.authorizationVersion;
function actorValid(actor: PlayMindLibraryActor) {
  if (!actor || !libraryIdentity(actor.principalId) || !libraryIdentity(actor.actorId)
      || !libraryIdentity(actor.authorizationVersion)) throw new Error('LIBRARY_ACTOR_INVALID');
  return Object.freeze({ ...actor });
}
function request(input: unknown): PlayMindLibraryRuntimeRequest {
  const data = libraryJson(input, 16384) as Record<string, LibraryJson>;
  const keys = ['schema', 'requestId', 'coreIds', 'topology', 'randomSeed', 'intent'];
  if (!data || Array.isArray(data) || typeof data !== 'object' || Object.keys(data).length !== keys.length
      || Object.keys(data).some(key => !keys.includes(key)) || data.schema !== 'playmind-library-runtime-request-v1'
      || !libraryIdentity(data.requestId) || !Array.isArray(data.coreIds) || data.coreIds.length < 1 || data.coreIds.length > 3
      || data.coreIds.some(id => typeof id !== 'string') || new Set(data.coreIds).size !== data.coreIds.length
      || !LIBRARY_MIX_TOPOLOGIES.includes(data.topology as LibraryMixTopology)
      || typeof data.randomSeed !== 'string' || !data.randomSeed.length || data.randomSeed.length > 128
      || typeof data.intent !== 'string' || !data.intent.trim() || data.intent.length > 2048) throw new Error('LIBRARY_RUNTIME_REQUEST_INVALID');
  return data as unknown as PlayMindLibraryRuntimeRequest;
}

/** Separate offline-preparable host. Does not widen the existing Lab snapshot or mount HTTP. */
export function createPlayMindLibraryRuntimeCoordinator(options: PlayMindLibraryCoordinatorOptions) {
  const registry = new Map<string, { binding: PlayMindRuntimeBinding; port: PlayMindRuntimePort | null }>();
  for (const source of options.bindings) {
    const match = /^G(\d{2})-(\d{2})$/.exec(source.coreId);
    if (!match || +match[1] < 1 || +match[1] > 20 || +match[2] < 1 || +match[2] > 12 || registry.has(source.coreId)
        || !libraryIdentity(source.id) || !libraryIdentity(source.gameType)
        || !source.title || !source.inputModel || !source.sessionModel) throw new Error('LIBRARY_RUNTIME_REGISTRY_INVALID');
    const binding = Object.freeze({ coreId: source.coreId, id: source.id, gameType: source.gameType,
      title: source.title, inputModel: source.inputModel, sessionModel: source.sessionModel });
    const port = options.bindNative(binding);
    if (port) {
      const c = port.contract;
      if (!libraryIdentity(c.id) || !libraryIdentity(c.runtimeVersion) || !libraryIdentity(c.capabilitySnapshotId)
          || ![c.apkSha256, c.actionDigest, c.rulesDigest, c.uiDigest, c.outcomeDigest].every(sha)
          || !c.supportsTopologies.length || c.supportsTopologies.some(topology => !LIBRARY_MIX_TOPOLOGIES.includes(topology))) {
        throw new Error('LIBRARY_RUNTIME_CONTRACT_INVALID');
      }
    }
    registry.set(binding.coreId, { binding, port });
  }
  if (registry.size !== 240) throw new Error('LIBRARY_RUNTIME_FULL_CATALOGUE_REQUIRED');
  // In-memory protection only, not durable cross-process idempotency.
  const receipts = new Map<string, string>();
  let generating = false;
  const check = (signal: AbortSignal) => { if (signal.aborted) throw new Error('LIBRARY_ABORTED'); };
  async function authorize(context: unknown, signal: AbortSignal, initial?: PlayMindLibraryActor) {
    check(signal); const current = actorValid(await options.authorize(context, signal)); check(signal);
    if (initial && !sameActor(initial, current)) throw new Error('LIBRARY_AUTHORIZATION_CHANGED');
    return current;
  }
  return Object.freeze({
    describe() {
      return { schema: 'playmind-library-runtime-coverage-v1', addressable: registry.size,
        bindings: [...registry.values()].map(({ binding, port }) => ({ ...binding,
          kernelKind: binding.gameType.startsWith('atomic-') ? 'generic-atomic-not-specialized-mechanism' : 'specialized-source-route',
          hostContractBound: !!port, gameplayExecuted: false, appAdmission: 'requires-current-host-admission' })),
        productionEnabled: false, publication: 'blocked', rewardsGranted: false };
    },
    async generateAndOpen(input: unknown, context: unknown, signal: AbortSignal) {
      if (generating) throw new Error('LIBRARY_GENERATION_BUSY');
      // Acquire before the first await; also release if validation/admission fails early.
      generating = true;
      try {
      const parsed = request(input), actor = await authorize(context, signal);
      const key = `${actor.principalId}:${parsed.requestId}`, fingerprint = hash(parsed);
      const previous = receipts.get(key);
      if (previous) throw new Error(previous === fingerprint ? 'LIBRARY_REQUEST_ALREADY_ATTEMPTED' : 'LIBRARY_REQUEST_CONFLICT');
      if (receipts.size >= 2048) throw new Error('LIBRARY_RECEIPT_BOUND');
      const selected = parsed.coreIds.map(id => {
        const entry = registry.get(id);
        if (!entry?.port) throw new Error(`LIBRARY_NATIVE_HOST_NOT_BOUND:${id}`);
        if (!entry.port.contract.supportsTopologies.includes(parsed.topology)) throw new Error(`LIBRARY_TOPOLOGY_NOT_SUPPORTED:${id}`);
        return { binding: entry.binding, port: entry.port };
      });
      const policy = options.mixPolicy(selected.map(entry => entry.binding), actor, parsed.topology);
      if (policy.topology !== parsed.topology) throw new Error('LIBRARY_MIX_POLICY_TOPOLOGY');
      receipts.set(key, fingerprint);
      const opened = new Map<string, LibraryNativeSessionPort>();
      let assembly: PlayMindLibraryMixSession | null = null;
      try {
        for (const entry of selected) { check(signal); await options.admit(entry.binding, entry.port.contract, 'before-model', signal); }
        const generated = libraryJson(await options.generate(libraryJson({
          schema: 'playmind-library-complete-parts-v1', request: parsed,
          // Current host contracts, not stale input labels from the legacy pipeline.
          nativeContracts: selected.map(entry => ({ coreId: entry.binding.coreId, gameType: entry.binding.gameType,
            ...entry.port.contract })),
          requirements: ['Return only {schema,parts}; parts must exactly match selected coreIds.',
            'Each part definition must be accepted by its trusted action/rules/UI/outcome compiler.',
            'Do not invent capabilities, bridge transfers, code or reward grants.'],
        }), signal), 196608) as Record<string, LibraryJson>;
        await authorize(context, signal, actor);
        if (!generated || Array.isArray(generated) || typeof generated !== 'object'
            || Object.keys(generated).length !== 2 || generated.schema !== 'playmind-library-complete-parts-v1'
            || !Array.isArray(generated.parts) || generated.parts.length !== selected.length) throw new Error('LIBRARY_MODEL_PARTS_INVALID');
        const partById = new Map<string, LibraryJson>();
        for (const value of generated.parts) {
          if (!value || Array.isArray(value) || typeof value !== 'object'
              || Object.keys(value).length !== 2 || typeof value.coreId !== 'string' || !('definition' in value)
              || !selected.some(entry => entry.binding.coreId === value.coreId) || partById.has(value.coreId)) throw new Error('LIBRARY_MODEL_CORE_INVALID');
          partById.set(value.coreId, libraryJson(value.definition));
        }
        for (const entry of selected) {
          await options.admit(entry.binding, entry.port.contract, 'after-model', signal);
          const compiled = await entry.port.compile(partById.get(entry.binding.coreId)!, signal);
          check(signal);
          if (!sha(compiled.definitionDigest) || hash(libraryJson(compiled.definition)) !== compiled.definitionDigest) throw new Error('LIBRARY_COMPILED_DIGEST');
          await authorize(context, signal, actor);
          await options.admit(entry.binding, entry.port.contract, 'before-open', signal);
          opened.set(entry.binding.coreId, await entry.port.open(compiled, signal));
        }
        await authorize(context, signal, actor);
        assembly = new PlayMindLibraryMixSession(opened, policy);
        const session = assembly;
        let busy = false;
        return Object.freeze({
          snapshot: async (currentContext: unknown, currentSignal: AbortSignal) => {
            if (busy) throw new Error('LIBRARY_SESSION_BUSY');
            await authorize(currentContext, currentSignal, actor); return session.snapshot();
          },
          dispatch: async (command: LibraryMixCommand, currentContext: unknown, currentSignal: AbortSignal) => {
            if (busy) throw new Error('LIBRARY_SESSION_BUSY');
            busy = true; let checkpoint: ReturnType<PlayMindLibraryMixSession['checkpoint']> | null = null;
            try {
              await authorize(currentContext, currentSignal, actor);
              for (const entry of selected) await options.admit(entry.binding, entry.port.contract, 'before-action', currentSignal);
              checkpoint = session.checkpoint();
              const result = session.dispatch(actor.actorId, command);
              for (const entry of selected) await options.admit(entry.binding, entry.port.contract, 'after-action', currentSignal);
              await authorize(currentContext, currentSignal, actor);
              return result;
            } catch (error) {
              if (checkpoint) { try { session.restore(checkpoint); } finally { session.close(); } }
              throw error;
            } finally { busy = false; }
          },
          close: () => session.close(),
          publication: 'blocked', rewardsGranted: false,
        });
      } catch (error) {
        if (assembly) assembly.close();
        else for (const port of opened.values()) { try { port.close(); } catch { /* preserve original failure */ } }
        throw error;
      }
      } finally { generating = false; }
    },
  });
}
