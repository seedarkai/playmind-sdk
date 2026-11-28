/** In-memory composition. Ports must not perform external writes or grant rewards. */
export type LibraryJson = null | boolean | number | string | LibraryJson[] | { [key: string]: LibraryJson };
export type LibraryMixTopology = 'layered' | 'sequential' | 'embedded' | 'economic-coupling'
  | 'meta-progression' | 'role-split' | 'world-spatial';
export interface LibraryPortSnapshot {
  phase: 'playing' | 'paused' | 'won' | 'lost';
  view: LibraryJson;
}
export interface LibraryNativeEvent { id: string; amount: number }
export interface LibraryNativeSessionPort {
  snapshot(): LibraryPortSnapshot;
  checkpoint(): unknown;
  restore(checkpoint: unknown): void;
  dispatch(action: LibraryJson): { accepted: boolean; events: LibraryNativeEvent[] };
  receive(resource: string, amount: number): void;
  pause(paused: boolean): void;
  close(): void;
}
export interface LibraryResourceBridge {
  id: string;
  sourceCoreId: string;
  eventId: string;
  targetCoreId: string;
  resource: string;
  multiplier: number;
  maxPerCommand: number;
  maxTotal: number;
}
export interface LibraryMixPolicy {
  id: string;
  topology: LibraryMixTopology;
  /** Server-owned actor IDs, not role names supplied in model output. */
  actorsByCore: Readonly<Record<string, readonly string[]>>;
  bridges: readonly LibraryResourceBridge[];
  /** Reads server-owned current position, never an action's claimed coordinates. */
  spatialCoreForActor?: (actorId: string) => string | null;
}
export const LIBRARY_MIX_TOPOLOGIES: readonly LibraryMixTopology[] = Object.freeze([
  'layered', 'sequential', 'embedded', 'economic-coupling', 'meta-progression', 'role-split', 'world-spatial',
]);
export function libraryIdentity(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}
/** Reject non-JSON, prototype keys, nonfinite values and unbounded model/native data. */
export function libraryJson(input: unknown, maxBytes = 65536): LibraryJson {
  function visit(value: unknown, depth: number): LibraryJson {
    if (depth > 16) throw new Error('LIBRARY_JSON_DEPTH');
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.length <= 8192) return value;
    if (Array.isArray(value)) {
      if (value.length > 2048) throw new Error('LIBRARY_JSON_ARRAY_BOUND');
      return value.map(item => visit(item, depth + 1));
    }
    if (value && typeof value === 'object'
        && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
      const entries = Object.entries(value);
      if (entries.length > 128) throw new Error('LIBRARY_JSON_OBJECT_BOUND');
      const output: Record<string, LibraryJson> = {};
      for (const [key, child] of entries) {
        if (key.length > 128 || ['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('LIBRARY_JSON_KEY');
        output[key] = visit(child, depth + 1);
      }
      return output;
    }
    throw new Error('LIBRARY_JSON_VALUE');
  }
  const output = visit(input, 0);
  if (new TextEncoder().encode(JSON.stringify(output)).length > maxBytes) throw new Error('LIBRARY_JSON_BYTE_BOUND');
  return output;
}
export interface LibraryMixCommand {
  commandId: string;
  kind: 'action' | 'enter' | 'pause' | 'resume';
  coreId?: string;
  action?: LibraryJson;
}
export interface LibraryMixCheckpoint {
  owner: object;
  native: unknown[];
  active: number;
  embedded: string | null;
  paused: boolean;
  totals: Record<string, number>;
  sequence: number;
}

/** Owns already-created native sessions. It is not a physics/world-geometry merger. */
export class PlayMindLibraryMixSession {
  private readonly owner = {};
  private readonly ids: string[];
  private readonly policy: LibraryMixPolicy;
  private active = 0;
  private embedded: string | null = null;
  private paused = false;
  private poisoned = false;
  private closed = false;
  private totals: Record<string, number> = {};
  private sequence = 0;
  private readonly receipts = new Map<string, string>();

  constructor(private readonly ports: ReadonlyMap<string, LibraryNativeSessionPort>, inputPolicy: LibraryMixPolicy) {
    this.ids = [...ports.keys()];
    if (this.ids.length < 1 || this.ids.length > 3 || this.ids.some(id => !libraryIdentity(id))
        || !libraryIdentity(inputPolicy.id) || !LIBRARY_MIX_TOPOLOGIES.includes(inputPolicy.topology)) {
      throw new Error('LIBRARY_MIX_POLICY_INVALID');
    }
    const actors: Record<string, readonly string[]> = {};
    for (const id of this.ids) {
      const allowed = inputPolicy.actorsByCore[id];
      if (!allowed?.length || allowed.length > 8 || allowed.some(actor => !libraryIdentity(actor))) throw new Error('LIBRARY_MIX_ACTOR_POLICY');
      actors[id] = Object.freeze([...allowed]);
    }
    if (inputPolicy.bridges.length > 12) throw new Error('LIBRARY_MIX_BRIDGE_BOUND');
    const bridges = inputPolicy.bridges.map(bridge => {
      if (!libraryIdentity(bridge.id) || !libraryIdentity(bridge.eventId) || !libraryIdentity(bridge.resource)
          || !this.ids.includes(bridge.sourceCoreId) || !this.ids.includes(bridge.targetCoreId)
          || bridge.sourceCoreId === bridge.targetCoreId
          || !Number.isFinite(bridge.multiplier) || bridge.multiplier <= 0 || bridge.multiplier > 100
          || !Number.isFinite(bridge.maxPerCommand) || bridge.maxPerCommand <= 0 || bridge.maxPerCommand > 10000
          || !Number.isFinite(bridge.maxTotal) || bridge.maxTotal < bridge.maxPerCommand || bridge.maxTotal > 100000) {
        throw new Error('LIBRARY_MIX_BRIDGE_INVALID');
      }
      return Object.freeze({ ...bridge });
    });
    if (new Set(bridges.map(bridge => bridge.id)).size !== bridges.length) throw new Error('LIBRARY_MIX_DUPLICATE_BRIDGE');
    if (inputPolicy.topology === 'economic-coupling' && !bridges.length) throw new Error('LIBRARY_MIX_RESOURCE_BRIDGE_REQUIRED');
    if (inputPolicy.topology === 'world-spatial' && !inputPolicy.spatialCoreForActor) throw new Error('LIBRARY_MIX_SPATIAL_HOST_REQUIRED');
    this.policy = { id: inputPolicy.id, topology: inputPolicy.topology, actorsByCore: Object.freeze(actors),
      bridges: Object.freeze(bridges), spatialCoreForActor: inputPolicy.spatialCoreForActor };
    for (const port of ports.values()) {
      if (port.snapshot().phase !== 'playing') throw new Error('LIBRARY_MIX_INITIAL_STATE');
    }
    this.synchronizePause();
  }
  private usable() { if (this.closed || this.poisoned) throw new Error('LIBRARY_MIX_CLOSED_OR_POISONED'); }
  private isOrdered() { return this.policy.topology === 'sequential' || this.policy.topology === 'meta-progression'; }
  private allowedCore(id: string) {
    if (this.isOrdered()) return id === this.ids[this.active];
    if (this.policy.topology === 'embedded') return id === (this.embedded ?? this.ids[0]);
    return true;
  }
  private synchronizePause() {
    for (const [id, port] of this.ports) {
      const phase = port.snapshot().phase;
      if (phase === 'playing' || phase === 'paused') port.pause(this.paused || !this.allowedCore(id));
    }
  }
  checkpoint(): LibraryMixCheckpoint {
    this.usable();
    return { owner: this.owner, native: this.ids.map(id => this.ports.get(id)!.checkpoint()), active: this.active,
      embedded: this.embedded, paused: this.paused, totals: { ...this.totals }, sequence: this.sequence };
  }
  restore(checkpoint: LibraryMixCheckpoint) {
    this.usable();
    if (checkpoint.owner !== this.owner) throw new Error('LIBRARY_MIX_CHECKPOINT_OWNER');
    try {
      this.ids.forEach((id, i) => this.ports.get(id)!.restore(checkpoint.native[i]));
      this.active = checkpoint.active; this.embedded = checkpoint.embedded; this.paused = checkpoint.paused;
      this.totals = { ...checkpoint.totals }; this.sequence = checkpoint.sequence;
    } catch { this.poisoned = true; throw new Error('LIBRARY_MIX_ROLLBACK_FAILED'); }
  }
  snapshot() {
    this.usable();
    const parts = this.ids.map(coreId => {
      const state = this.ports.get(coreId)!.snapshot();
      if (!['playing', 'paused', 'won', 'lost'].includes(state.phase)) throw new Error('LIBRARY_MIX_NATIVE_PHASE');
      return { coreId, phase: state.phase, view: libraryJson(state.view), inputActive: !this.paused && this.allowedCore(coreId) };
    });
    return { schema: 'playmind-library-mix-session-v1', topology: this.policy.topology, policyId: this.policy.id,
      phase: parts.some(part => part.phase === 'lost') ? 'lost' : parts.every(part => part.phase === 'won') ? 'won' : this.paused ? 'paused' : 'playing',
      parts, localResourceTotals: { ...this.totals }, sequence: this.sequence,
      sharedWorldGeometryVerified: false, productionWalletUsed: false, rewardsGranted: false, publication: 'blocked' };
  }
  /** Coordinator serializes/authenticates calls. This mutates only rollback-capable local ports. */
  dispatch(actorId: string, input: LibraryMixCommand) {
    this.usable();
    const raw = libraryJson(input) as Record<string, LibraryJson>;
    if (!libraryIdentity(actorId) || !libraryIdentity(raw.commandId)
        || !['action', 'enter', 'pause', 'resume'].includes(raw.kind as string)) throw new Error('LIBRARY_MIX_COMMAND_INVALID');
    const expected = raw.kind === 'action' ? ['commandId', 'kind', 'coreId', 'action']
      : raw.kind === 'enter' ? ['commandId', 'kind', 'coreId'] : ['commandId', 'kind'];
    if (Object.keys(raw).length !== expected.length || Object.keys(raw).some(key => !expected.includes(key))) throw new Error('LIBRARY_MIX_COMMAND_FIELDS');
    const fingerprint = JSON.stringify({ actorId, raw });
    const previous = this.receipts.get(input.commandId);
    if (previous) {
      if (previous !== fingerprint) throw new Error('LIBRARY_MIX_COMMAND_CONFLICT');
      return { duplicate: true, snapshot: this.snapshot() };
    }
    if (this.receipts.size >= 2048) throw new Error('LIBRARY_MIX_COMMAND_BOUND');
    if (!this.ids.some(id => this.policy.actorsByCore[id].includes(actorId))) throw new Error('LIBRARY_MIX_ACTOR_DENIED');
    const before = this.checkpoint();
    try {
      const phase = this.snapshot().phase;
      if (phase === 'won' || phase === 'lost') throw new Error('LIBRARY_MIX_TERMINAL');
      if (input.kind === 'pause') {
        if (this.paused) throw new Error('LIBRARY_MIX_ALREADY_PAUSED');
        this.paused = true; this.synchronizePause();
      } else if (input.kind === 'resume') {
        if (!this.paused) throw new Error('LIBRARY_MIX_NOT_PAUSED');
        this.paused = false; this.synchronizePause();
      } else {
        if (this.paused) throw new Error('LIBRARY_MIX_PAUSED');
        const id = input.coreId;
        if (!id || !this.ports.has(id) || !this.policy.actorsByCore[id].includes(actorId)) throw new Error('LIBRARY_MIX_CORE_OR_ROLE_DENIED');
        if (input.kind === 'enter') {
          if (this.policy.topology !== 'embedded' || this.embedded || id === this.ids[0]
              || this.ports.get(id)!.snapshot().phase === 'won') throw new Error('LIBRARY_MIX_ENTER_DENIED');
          this.embedded = id; this.synchronizePause();
        } else {
          if (!this.allowedCore(id)) throw new Error('LIBRARY_MIX_STAGE_INACTIVE');
          if (this.policy.topology === 'world-spatial' && this.policy.spatialCoreForActor!(actorId) !== id) throw new Error('LIBRARY_MIX_REGION_DENIED');
          const result = this.ports.get(id)!.dispatch(libraryJson(input.action));
          if (!result.accepted) throw new Error('LIBRARY_MIX_NATIVE_ACTION_REJECTED');
          if (!Array.isArray(result.events) || result.events.length > 32) throw new Error('LIBRARY_MIX_EVENT_BOUND');
          const seen = new Set<string>();
          for (const event of result.events) {
            if (!libraryIdentity(event.id) || seen.has(event.id) || !Number.isFinite(event.amount)
                || event.amount < 0 || event.amount > 10000) throw new Error('LIBRARY_MIX_EVENT_INVALID');
            seen.add(event.id);
            for (const bridge of this.policy.bridges) {
              if (bridge.sourceCoreId !== id || bridge.eventId !== event.id) continue;
              const amount = event.amount * bridge.multiplier, total = (this.totals[bridge.id] ?? 0) + amount;
              if (!Number.isFinite(amount) || amount > bridge.maxPerCommand || total > bridge.maxTotal) throw new Error('LIBRARY_MIX_RESOURCE_BOUND');
              this.ports.get(bridge.targetCoreId)!.receive(bridge.resource, amount); this.totals[bridge.id] = total;
            }
          }
          if (this.isOrdered() && this.ports.get(id)!.snapshot().phase === 'won' && this.active < this.ids.length - 1) this.active++;
          if (this.embedded && this.ports.get(this.embedded)!.snapshot().phase === 'won') this.embedded = null;
          this.synchronizePause();
        }
      }
      this.sequence++;
      const snapshot = this.snapshot();
      this.receipts.set(input.commandId, fingerprint);
      return { duplicate: false, snapshot };
    } catch (error) { this.restore(before); throw error; }
  }
  /** Called after an outer authorization failure; prevents replaying cached mutated output. */
  close() {
    if (this.closed) return;
    this.closed = true;
    for (const port of this.ports.values()) { try { port.close(); } catch { /* host reports cleanup separately */ } }
  }
}
