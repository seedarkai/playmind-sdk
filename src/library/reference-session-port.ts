/** Source-only synchronous reference bridge. No APK claims or production effects. */
export type ReferenceCoreId = 'G02-01' | 'G02-02' | 'G02-03' | 'G02-04';
export type ReferencePhase = 'playing' | 'paused' | 'won' | 'lost';
export type ReferenceJson = null | boolean | number | string
  | ReferenceJson[] | { [key: string]: ReferenceJson };

export interface ReferenceObservation {
  phase: ReferencePhase;
  view: ReferenceJson;
}

/**
 * Bind a real rule engine here, never a mock success implementation.
 * All callbacks MUST be synchronous, deterministic, memory-only and without
 * network, rewards, inventory, storage writes, random reseeding or wall clocks.
 * create() must reconstruct the same validated initial definition on every call.
 * The host translates native snapshots/commands without changing game rules.
 */
export interface ReferenceEngineBinding<Engine> {
  create(): Engine;
  observe(engine: Engine): ReferenceObservation;
  dispatch(engine: Engine, action: ReferenceJson): { accepted: boolean };
  pause(engine: Engine, paused: boolean): void;
  dispose(engine: Engine): void;
}

export interface ReferencePortOptions<Engine> {
  scope: 'isolated-reference-only';
  coreId: ReferenceCoreId;
  // Host-issued unique per session. Not a model-supplied identifier.
  sessionId: string;
  engine: ReferenceEngineBinding<Engine>;
  maxCommands?: number;
}

/** Structurally matches the synchronous Mix session port, without APK admission. */
export interface ReferenceSessionPort {
  snapshot(): ReferenceObservation;
  checkpoint(): unknown;
  restore(checkpoint: unknown): void;
  dispatch(action: unknown): {
    accepted: boolean;
    events: Array<{ id: string; amount: number }>;
  };
  receive(resource: string, amount: number): void;
  pause(paused: boolean): void;
  close(): void;
}

type Command = { kind: 'action'; action: ReferenceJson } | { kind: 'pause'; paused: boolean };
interface JournalEntry { command: Command; state: string; bytes: number }
interface SavedCheckpoint { entries: readonly JournalEntry[]; state: string; bytes: number }

const MAX_JSON_BYTES = 65536;
const MAX_JOURNAL_BYTES = 2 * 1024 * 1024;

function byteLength(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const point = character.codePointAt(0)!;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  return bytes;
}

function jsonCopy(input: unknown): ReferenceJson {
  const active = new Set<object>();
  let nodes = 0;
  function copy(value: unknown, depth: number): ReferenceJson {
    if (++nodes > 8192 || depth > 16) throw new Error('reference-json-limit');
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.length <= 32768) return value;
    if (!value || typeof value !== 'object') throw new Error('reference-json-value');
    if (active.has(value)) throw new Error('reference-json-cycle');
    active.add(value);
    try {
      if (Array.isArray(value)) {
        if (value.length > 4096) throw new Error('reference-json-array');
        const result: ReferenceJson[] = [];
        for (let i = 0; i < value.length; i++) {
          if (!Object.prototype.hasOwnProperty.call(value, i)) throw new Error('reference-json-hole');
          result.push(copy(value[i], depth + 1));
        }
        return result;
      }
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) throw new Error('reference-json-prototype');
      const keys = Object.keys(value).sort();
      if (keys.length > 128 || Object.getOwnPropertySymbols(value).length) {
        throw new Error('reference-json-keys');
      }
      const result: { [key: string]: ReferenceJson } = Object.create(null);
      for (const key of keys) {
        if (key.length > 128 || ['__proto__', 'prototype', 'constructor'].includes(key)) {
          throw new Error('reference-json-key');
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
        if (!Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
          throw new Error('reference-json-accessor');
        }
        result[key] = copy(descriptor.value, depth + 1);
      }
      return result;
    } finally { active.delete(value); }
  }
  const result = copy(input, 0);
  if (byteLength(JSON.stringify(result)) > MAX_JSON_BYTES) throw new Error('reference-json-bytes');
  return result;
}

function synchronous<T>(value: T): T {
  if (value && (typeof value === 'object' || typeof value === 'function')
    && typeof (value as { then?: unknown }).then === 'function') {
    throw new Error('reference-async-binding-forbidden');
  }
  return value;
}

export function createReferenceSessionPort<Engine>(options: ReferencePortOptions<Engine>): ReferenceSessionPort {
  const cores: readonly string[] = ['G02-01', 'G02-02', 'G02-03', 'G02-04'];
  const maxCommands = options.maxCommands ?? 512;
  if (options.scope !== 'isolated-reference-only' || !cores.includes(options.coreId)
    || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(options.sessionId)
    || !Number.isInteger(maxCommands) || maxCommands < 1 || maxCommands > 2048) {
    throw new Error('reference-port-options');
  }
  // Capture callback references, not a caller-mutable configuration object.
  const binding = options.engine;
  const create = binding.create.bind(binding);
  const observe = binding.observe.bind(binding);
  const dispatch = binding.dispatch.bind(binding);
  const pause = binding.pause.bind(binding);
  const dispose = binding.dispose.bind(binding);
  const eventId = options.sessionId + ':' + options.coreId + ':won';
  let engine = synchronous(create());
  let closed = false;
  let journal: JournalEntry[] = [];
  let journalBytes = 0;
  const checkpoints = new WeakMap<object, SavedCheckpoint>();

  function observation(target: Engine): ReferenceObservation {
    const value = synchronous(observe(target));
    if (!value || !['playing', 'paused', 'won', 'lost'].includes(value.phase)) {
      throw new Error('reference-invalid-observation');
    }
    return { phase: value.phase, view: jsonCopy(value.view) };
  }
  function state(target: Engine): string { return JSON.stringify(observation(target)); }
  function requireOpen() { if (closed) throw new Error('reference-session-closed'); }
  function discard(target: Engine) {
    // Cleanup is best-effort. It must never implement external game effects.
    try { synchronous(dispose(target)); } catch { /* fail-closed state is retained */ }
  }
  let initial: string;
  try {
    const first = observation(engine);
    if (first.phase !== 'playing') throw new Error('reference-initial-state-not-playing');
    initial = JSON.stringify(first);
  } catch (error) { closed = true; discard(engine); throw error; }

  function apply(target: Engine, command: Command): boolean {
    if (command.kind === 'pause') {
      synchronous(pause(target, command.paused));
      const phase = observation(target).phase;
      if (phase !== (command.paused ? 'paused' : 'playing')) {
        throw new Error('reference-pause-not-applied');
      }
      return true;
    }
    const result = synchronous(dispatch(target, jsonCopy(command.action)));
    if (!result || typeof result.accepted !== 'boolean') throw new Error('reference-invalid-dispatch');
    return result.accepted;
  }

  function reconstruct(entries: readonly JournalEntry[], expected: string): Engine {
    const replacement = synchronous(create());
    if (replacement === engine) throw new Error('reference-factory-reused-session');
    try {
      if (state(replacement) !== initial) throw new Error('reference-nondeterministic-initial-state');
      for (const entry of entries) {
        if (!apply(replacement, entry.command) || state(replacement) !== entry.state) {
          throw new Error('reference-replay-diverged');
        }
      }
      if (state(replacement) !== expected) throw new Error('reference-checkpoint-diverged');
      return replacement;
    } catch (error) { discard(replacement); throw error; }
  }

  function replaceFrom(entries: readonly JournalEntry[], expected: string) {
    const replacement = reconstruct(entries, expected);
    const previous = engine;
    engine = replacement;
    discard(previous);
  }

  function rollback(expected: string) {
    try { replaceFrom(journal, expected); }
    catch (error) { closed = true; discard(engine); throw error; }
  }

  function execute(command: Command): boolean {
    requireOpen();
    if (journal.length >= maxCommands) throw new Error('reference-command-capacity');
    const before = state(engine);
    let accepted: boolean;
    let after: string;
    let bytes: number;
    try {
      accepted = apply(engine, command);
      after = state(engine);
      bytes = byteLength(after) + byteLength(JSON.stringify(command));
      if (accepted && journalBytes + bytes > MAX_JOURNAL_BYTES) {
        throw new Error('reference-journal-capacity');
      }
    } catch (error) { rollback(before); throw error; }
    if (!accepted) {
      if (after !== before) rollback(before);
      return false;
    }
    journal.push({ command, state: after, bytes });
    journalBytes += bytes;
    return true;
  }

  return {
    snapshot() { requireOpen(); return observation(engine); },
    checkpoint() {
      requireOpen();
      const token = Object.freeze(Object.create(null)) as object;
      checkpoints.set(token, { entries: journal.slice(), state: state(engine), bytes: journalBytes });
      return token;
    },
    restore(checkpoint) {
      requireOpen();
      if (!checkpoint || typeof checkpoint !== 'object') throw new Error('reference-invalid-checkpoint');
      const saved = checkpoints.get(checkpoint);
      if (!saved) throw new Error('reference-foreign-checkpoint');
      // Reconstruct before swapping; an invalid replay cannot partially restore.
      try { replaceFrom(saved.entries, saved.state); }
      catch (error) { closed = true; discard(engine); throw error; }
      journal = saved.entries.slice();
      journalBytes = saved.bytes;
    },
    dispatch(action) {
      requireOpen();
      if (observation(engine).phase !== 'playing') return { accepted: false, events: [] };
      const accepted = execute({ kind: 'action', action: jsonCopy(action) });
      return {
        accepted,
        events: accepted && observation(engine).phase === 'won'
          ? [{ id: eventId, amount: 1 }] : [],
      };
    },
    receive(_resource, _amount) {
      requireOpen();
      // Never pretend an accounting-only balance changed the native rules.
      throw new Error('reference-resource-bridge-not-implemented');
    },
    pause(paused) {
      requireOpen();
      if (typeof paused !== 'boolean') throw new Error('reference-invalid-pause');
      const phase = observation(engine).phase;
      if (phase === 'won' || phase === 'lost' || phase === (paused ? 'paused' : 'playing')) return;
      execute({ kind: 'pause', paused });
    },
    close() {
      if (closed) return;
      closed = true;
      journal = [];
      journalBytes = 0;
      discard(engine);
    },
  };
}
