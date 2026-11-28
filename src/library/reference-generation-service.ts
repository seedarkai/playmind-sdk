import {
  FourCoreArtifact as CompiledPlayableReference, FourCoreId as PlayableReferenceCoreId,
  createFourCoreReferenceSession as createPlayableReferenceSession,
} from './four-core-reference';
import { ReferenceJson, ReferenceSessionPort } from './reference-session-port';
import {
  exactReferenceObject, parseReferenceGenerationRequest, referenceGenerationInstructions,
  referenceGenerationOutputSchema, validReferenceId,
} from './reference-generation-schema';

export interface ReferenceGenerationPrincipal {
  userId: string;
  authVersion: string;
  active: boolean;
}
export interface ConfiguredReferenceModel {
  name: string;
  artifactSha256: string;
  execution: 'local-only';
}
export interface ReferenceInferenceRequest {
  model: Readonly<ConfiguredReferenceModel>;
  coreId: PlayableReferenceCoreId;
  instructions: string;
  input: { text: string; seed: string };
  outputSchema: ReferenceJson;
}
export interface ReferenceGenerationOptions {
  model: ConfiguredReferenceModel;
  crypto: Crypto;
  // The host must authenticate the actual actor, consult current account state
  // and enforce generation entitlement/rate limits. Actor never enters prompts.
  authorize(actor: unknown, signal: AbortSignal): Promise<ReferenceGenerationPrincipal | null>;
  // Must verify the actual selected local worker/artifact before AND after inference.
  // Configuration strings alone are not proof of execution location or identity.
  admitModel(model: Readonly<ConfiguredReferenceModel>, signal: AbortSignal): Promise<boolean>;
  // Bounded raw JSON output only. No retry, cloud fallback, tools or model startup.
  infer(request: ReferenceInferenceRequest, signal: AbortSignal): Promise<string>;
}

export class ReferenceGenerationError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
    this.name = 'ReferenceGenerationError';
  }
}

type Slot = {
  port: ReferenceSessionPort;
  compiled: CompiledPlayableReference;
  principal: ReferenceGenerationPrincipal;
  expiresAt: number;
  busy: boolean;
  commands: Set<string>;
};
export type ReferenceSessionView = ReturnType<ReferenceSessionPort['snapshot']>;
export interface ReferenceSessionReply {
  sessionId: string;
  coreId: PlayableReferenceCoreId;
  expiresAt: number;
  snapshot: ReferenceSessionView;
  events: Array<{ id: string; amount: number }>;
  accepted: boolean;
  execution: 'isolated-reference-only';
  rewardsGranted: false;
}

function textBytes(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const value = character.codePointAt(0)!;
    bytes += value < 128 ? 1 : value < 2048 ? 2 : value < 65536 ? 3 : 4;
  }
  return bytes;
}

export function createReferenceGenerationService(options: ReferenceGenerationOptions) {
  if (!options.model || typeof options.model.name !== 'string' || !options.model.name.trim()
    || options.model.name.length > 128 || /[\r\n\u0000]/.test(options.model.name)
    || !/^[a-f0-9]{64}$/.test(options.model.artifactSha256)
    || options.model.execution !== 'local-only') throw new Error('reference-model-configuration');
  const model: Readonly<ConfiguredReferenceModel> = Object.freeze({ ...options.model });
  const crypto = options.crypto;
  const authorize = options.authorize;
  const admitModel = options.admitModel;
  const infer = options.infer;
  const sessions = new Map<string, Slot>();
  const attempts = new Map<string, number>();
  const operations = new Set<AbortController>();
  let generating = false;
  let disposed = false;

  function live(signal: AbortSignal) {
    if (disposed) throw new ReferenceGenerationError(503, 'reference-service-closed');
    if (signal.aborted) throw new ReferenceGenerationError(408, 'reference-operation-cancelled');
  }
  function drop(id: string, slot: Slot) {
    if (sessions.get(id) === slot) sessions.delete(id);
    slot.port.close();
  }
  function prune() {
    const now = Date.now();
    for (const [key, expiry] of attempts) if (expiry <= now) attempts.delete(key);
    for (const [id, slot] of sessions) if (slot.expiresAt <= now) drop(id, slot);
  }
  function sessionId(): string {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    if (sessions.has(id)) throw new ReferenceGenerationError(503, 'reference-session-collision');
    return id;
  }
  async function operation<T>(parent: AbortSignal, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    parent.addEventListener('abort', abort, { once: true });
    if (parent.aborted) controller.abort();
    const timer = setTimeout(abort, 90000);
    operations.add(controller);
    try {
      live(controller.signal);
      return await run(controller.signal);
    } catch (error) {
      live(controller.signal);
      if (error instanceof ReferenceGenerationError) throw error;
      throw new ReferenceGenerationError(503, 'reference-operation-failed');
    } finally {
      operations.delete(controller);
      parent.removeEventListener('abort', abort);
      clearTimeout(timer);
    }
  }
  async function principal(actor: unknown, signal: AbortSignal): Promise<ReferenceGenerationPrincipal> {
    live(signal);
    const value = await authorize(actor, signal);
    live(signal);
    if (!value || !value.active || !validReferenceId(value.userId)
      || typeof value.authVersion !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(value.authVersion)) {
      throw new ReferenceGenerationError(401, 'reference-account-unavailable');
    }
    return { userId: value.userId, authVersion: value.authVersion, active: true };
  }
  async function samePrincipal(actor: unknown, previous: ReferenceGenerationPrincipal, signal: AbortSignal) {
    const current = await principal(actor, signal);
    if (current.userId !== previous.userId || current.authVersion !== previous.authVersion) {
      throw new ReferenceGenerationError(401, 'reference-authorization-changed');
    }
    return current;
  }
  async function requireModel(signal: AbortSignal) {
    live(signal);
    if (!await admitModel(model, signal)) throw new ReferenceGenerationError(503, 'reference-model-not-admitted');
    live(signal);
  }
  function reply(id: string, slot: Slot, accepted: boolean,
    events: Array<{ id: string; amount: number }> = []): ReferenceSessionReply {
    return {
      sessionId: id, coreId: slot.compiled.coreId, expiresAt: slot.expiresAt,
      snapshot: slot.port.snapshot(), accepted, events,
      execution: 'isolated-reference-only', rewardsGranted: false,
    };
  }
  async function access<T>(actor: unknown, id: string, parent: AbortSignal,
    run: (slot: Slot, signal: AbortSignal) => T): Promise<T> {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new ReferenceGenerationError(404, 'reference-session-unavailable');
    prune();
    const slot = sessions.get(id);
    if (!slot) throw new ReferenceGenerationError(404, 'reference-session-unavailable');
    if (slot.busy) throw new ReferenceGenerationError(409, 'reference-session-busy');
    slot.busy = true; // Before the first asynchronous authorization call.
    try {
      return await operation(parent, async signal => {
        const current = await principal(actor, signal);
        if (current.userId !== slot.principal.userId) {
          // Do not destroy another user's session on a foreign lookup.
          throw new ReferenceGenerationError(404, 'reference-session-unavailable');
        }
        if (current.authVersion !== slot.principal.authVersion) {
          drop(id, slot);
          throw new ReferenceGenerationError(401, 'reference-authorization-changed');
        }
        if (sessions.get(id) !== slot || slot.expiresAt <= Date.now()) {
          drop(id, slot);
          throw new ReferenceGenerationError(404, 'reference-session-unavailable');
        }
        live(signal);
        return run(slot, signal);
      });
    } finally { slot.busy = false; }
  }
  function claimCommand(slot: Slot, commandId: string) {
    if (!validReferenceId(commandId)) throw new ReferenceGenerationError(400, 'reference-command-id');
    if (slot.commands.has(commandId)) throw new ReferenceGenerationError(409, 'reference-command-already-attempted');
    if (slot.commands.size >= 512) throw new ReferenceGenerationError(429, 'reference-command-capacity');
    slot.commands.add(commandId);
  }

  return {
    async generate(actor: unknown, input: unknown, parent: AbortSignal): Promise<ReferenceSessionReply> {
      if (generating) throw new ReferenceGenerationError(409, 'reference-generation-busy');
      generating = true; // Guard precedes every await, including authentication.
      try {
        return await operation(parent, async signal => {
          prune();
          if (sessions.size >= 32 || attempts.size >= 128) {
            throw new ReferenceGenerationError(429, 'reference-generation-capacity');
          }
          let request;
          try { request = parseReferenceGenerationRequest(input); }
          catch { throw new ReferenceGenerationError(400, 'reference-generation-request-invalid'); }
          const coreId = request.coreId;
          const initial = await principal(actor, signal);
          const attemptKey = JSON.stringify([initial.userId, initial.authVersion, request.requestId]);
          if (attempts.has(attemptKey)) throw new ReferenceGenerationError(409, 'reference-request-already-attempted');
          attempts.set(attemptKey, Date.now() + 600000);
          await requireModel(signal);
          await samePrincipal(actor, initial, signal);
          const output = await infer({
            model, coreId, instructions: referenceGenerationInstructions(coreId),
            input: { text: request.text, seed: request.seed }, outputSchema: referenceGenerationOutputSchema(coreId),
          }, signal);
          live(signal);
          // No output is accepted on stale account rights or changed worker admission.
          await samePrincipal(actor, initial, signal);
          await requireModel(signal);
          if (typeof output !== 'string' || output.length > 16384 || textBytes(output) > 16384) {
            throw new ReferenceGenerationError(422, 'reference-model-output-size');
          }
          let envelope: Record<string, unknown>;
          try { envelope = exactReferenceObject(JSON.parse(output), ['schema', 'coreId', 'definition']); }
          catch { throw new ReferenceGenerationError(422, 'reference-model-output-json'); }
          if (envelope.schema !== 'playmind-reference-generated-v1' || envelope.coreId !== coreId) {
            throw new ReferenceGenerationError(422, 'reference-model-output-contract');
          }
          const id = sessionId();
          let opened: ReturnType<typeof createPlayableReferenceSession>;
          try { opened = createPlayableReferenceSession({ coreId, definition: envelope.definition, sessionId: id }); }
          catch { throw new ReferenceGenerationError(422, 'reference-generated-definition-rejected'); }
          let committed = false;
          try {
            live(signal);
            const latest = await samePrincipal(actor, initial, signal);
            live(signal);
            const slot: Slot = {
              port: opened.port, compiled: opened.compiled, principal: latest,
              expiresAt: Date.now() + 600000, busy: false, commands: new Set(),
            };
            const result = reply(id, slot, true);
            sessions.set(id, slot);
            committed = true;
            return result;
          } finally { if (!committed) opened.port.close(); }
        });
      } finally { generating = false; }
    },
    snapshot(actor: unknown, id: string, signal: AbortSignal): Promise<ReferenceSessionReply> {
      return access(actor, id, signal, slot => reply(id, slot, false));
    },
    dispatch(actor: unknown, id: string, commandId: string, action: unknown,
      signal: AbortSignal): Promise<ReferenceSessionReply> {
      return access(actor, id, signal, slot => {
        claimCommand(slot, commandId);
        const result = slot.port.dispatch(action);
        return reply(id, slot, result.accepted, result.events);
      });
    },
    pause(actor: unknown, id: string, commandId: string, paused: boolean,
      signal: AbortSignal): Promise<ReferenceSessionReply> {
      return access(actor, id, signal, slot => {
        if (typeof paused !== 'boolean') throw new ReferenceGenerationError(400, 'reference-pause-invalid');
        claimCommand(slot, commandId);
        slot.port.pause(paused);
        return reply(id, slot, true);
      });
    },
    restart(actor: unknown, id: string, commandId: string, signal: AbortSignal): Promise<ReferenceSessionReply> {
      return access(actor, id, signal, slot => {
        claimCommand(slot, commandId);
        const nextId = sessionId();
        const next = createPlayableReferenceSession({
          coreId: slot.compiled.coreId, definition: slot.compiled.definition, sessionId: nextId,
        });
        let committed = false;
        try {
          live(signal);
          const nextSlot: Slot = {
            port: next.port, compiled: next.compiled, principal: { ...slot.principal },
            expiresAt: slot.expiresAt, busy: false, commands: new Set(),
          };
          const result = reply(nextId, nextSlot, true);
          sessions.set(nextId, nextSlot);
          drop(id, slot);
          committed = true;
          return result;
        } finally { if (!committed) next.port.close(); }
      });
    },
    close(actor: unknown, id: string, signal: AbortSignal): Promise<void> {
      return access(actor, id, signal, slot => { drop(id, slot); });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const controller of operations) controller.abort();
      for (const [id, slot] of sessions) drop(id, slot);
      attempts.clear();
    },
  };
}
