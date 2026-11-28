/** Concrete reference bindings; never an APK, model, reward or production port. */
import {
  WarehouseDirection, WarehouseLayout, WarehouseRun, WAREHOUSE_PROFILE,
  applyWarehouseAction, createWarehouseRun, describeWarehouseRun,
} from '../playmind/warehouse-runtime';
import {
  LightGridLayout, LightGridRun, LIGHT_GRID_PROFILE, applyLightGridAction,
  createLightGridRun, parseLightGridLayout, solveLightGrid,
} from '../playmind/light-grid-runtime';
import {
  ReferenceEngineBinding, ReferenceJson, ReferenceSessionPort, createReferenceSessionPort,
} from './reference-session-port';

export const PLAYABLE_REFERENCE_CORE_IDS = ['G02-02', 'G02-04'] as const;
export type PlayableReferenceCoreId = typeof PLAYABLE_REFERENCE_CORE_IDS[number];
export interface ReferenceTap { readonly kind: 'tap'; readonly row: number; readonly column: number }

export type CompiledPlayableReference = {
  readonly coreId: 'G02-02';
  readonly definition: WarehouseLayout;
  readonly witness: readonly WarehouseDirection[];
  readonly execution: 'isolated-reference-only';
  readonly nativeAdmission: false;
  readonly rewardsGranted: false;
} | {
  readonly coreId: 'G02-04';
  readonly definition: LightGridLayout;
  readonly witness: readonly ReferenceTap[];
  readonly execution: 'isolated-reference-only';
  readonly nativeAdmission: false;
  readonly rewardsGranted: false;
};

const DIRECTIONS: readonly WarehouseDirection[] = ['up', 'down', 'left', 'right'];
const WAREHOUSE_SEARCH_LIMIT = 20000;

function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    || Object.getOwnPropertySymbols(value).length) throw new Error('reference-definition-object');
  const actual = Object.keys(value);
  if (actual.length !== keys.length || !keys.every(key => actual.includes(key))) {
    throw new Error('reference-definition-keys');
  }
  for (const key of actual) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (!Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new Error('reference-definition-accessor');
    }
  }
  return value as Record<string, unknown>;
}

function plainLayout(value: unknown, profile: string): {
  profile: string; rows: string[]; moveBudget: number;
} {
  const input = exactObject(value, ['profile', 'rows', 'moveBudget']);
  if (input.profile !== profile || !Number.isSafeInteger(input.moveBudget)
    || (input.moveBudget as number) < 1 || (input.moveBudget as number) > 512
    || !Array.isArray(input.rows) || input.rows.length < 3 || input.rows.length > 9) {
    throw new Error('reference-definition-shape');
  }
  const rows: string[] = [];
  for (let index = 0; index < input.rows.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(input.rows, String(index));
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')
      || typeof descriptor.value !== 'string' || descriptor.value.length < 3
      || descriptor.value.length > 9) throw new Error('reference-definition-row');
    rows.push(descriptor.value);
  }
  return { profile, rows, moveBudget: input.moveBudget as number };
}

function warehouseStateKey(run: WarehouseRun): string {
  return run.position.player + ':' + [...run.position.crates].sort((a, b) => a - b).join(',');
}

/** Conservative admission: reject unsolved/search-limited definitions, never repair rules. */
function warehouseWitness(initial: WarehouseRun): readonly WarehouseDirection[] {
  type Node = { run: WarehouseRun; parent: number; direction: WarehouseDirection | null };
  const queue: Node[] = [{ run: initial, parent: -1, direction: null }];
  const visited = new Set<string>([warehouseStateKey(initial)]);
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const direction of DIRECTIONS) {
      const transition = applyWarehouseAction(current.run, direction);
      if (transition.event === 'blocked' || transition.event === 'ignored') continue;
      if (transition.run.phase === 'won') {
        const reversed: WarehouseDirection[] = [direction];
        let ancestor = head;
        while (queue[ancestor].parent !== -1) {
          reversed.push(queue[ancestor].direction!);
          ancestor = queue[ancestor].parent;
        }
        const witness = reversed.reverse();
        // Replay with the real, unmodified run including undo history.
        let replay = createWarehouseRun(initial.layout);
        for (const action of witness) {
          const step = applyWarehouseAction(replay, action);
          if (step.event === 'blocked' || step.event === 'ignored') {
            throw new Error('reference-warehouse-witness-invalid');
          }
          replay = step.run;
        }
        if (replay.phase !== 'won' || replay.position.moves > initial.layout.moveBudget) {
          throw new Error('reference-warehouse-witness-invalid');
        }
        return Object.freeze(witness);
      }
      if (transition.run.phase !== 'playing') continue;
      const key = warehouseStateKey(transition.run);
      if (visited.has(key)) continue;
      if (queue.length >= WAREHOUSE_SEARCH_LIMIT) throw new Error('reference-warehouse-search-limit');
      visited.add(key);
      // Search only walks/pushes; undo history is irrelevant to future search.
      const run: WarehouseRun = { ...transition.run, history: [] };
      queue.push({ run, parent: head, direction });
    }
  }
  throw new Error('reference-warehouse-no-witness-within-budget');
}

export function compilePlayableReferenceDefinition(
  coreId: PlayableReferenceCoreId,
  value: unknown,
): CompiledPlayableReference {
  if (coreId === 'G02-02') {
    const input = plainLayout(value, WAREHOUSE_PROFILE);
    const run = createWarehouseRun({ profile: WAREHOUSE_PROFILE, rows: input.rows, moveBudget: input.moveBudget });
    return Object.freeze({
      coreId, definition: run.layout, witness: warehouseWitness(run),
      execution: 'isolated-reference-only', nativeAdmission: false, rewardsGranted: false,
    });
  }
  if (coreId === 'G02-04') {
    const input = plainLayout(value, LIGHT_GRID_PROFILE);
    const definition = parseLightGridLayout(input);
    const width = definition.rows[0].length;
    const witness = solveLightGrid(definition.rows).map(cell => Object.freeze({
      kind: 'tap' as const, row: Math.floor(cell / width), column: cell % width,
    }));
    let replay = createLightGridRun(definition);
    for (const action of witness) replay = applyLightGridAction(replay, action);
    if (replay.phase !== 'won' || replay.moves > definition.moveBudget) {
      throw new Error('reference-light-grid-witness-invalid');
    }
    return Object.freeze({
      coreId, definition, witness: Object.freeze(witness),
      execution: 'isolated-reference-only', nativeAdmission: false, rewardsGranted: false,
    });
  }
  throw new Error('reference-core-not-bound');
}

interface WarehouseBox { run: WarehouseRun; disposed: boolean }
interface LightGridBox { run: LightGridRun; disposed: boolean }
function requireLive(box: { disposed: boolean }) {
  if (box.disposed) throw new Error('reference-engine-disposed');
}

function warehouseBinding(layout: WarehouseLayout): ReferenceEngineBinding<WarehouseBox> {
  return {
    create: () => ({ run: createWarehouseRun(layout), disposed: false }),
    observe(box) {
      requireLive(box);
      const run = box.run;
      const nativeUi = describeWarehouseRun(run);
      return { phase: run.phase, view: {
        coreId: 'G02-02', profile: run.layout.profile,
        layout: { rows: [...run.layout.rows], moveBudget: run.layout.moveBudget },
        width: run.width, height: run.height, walls: [...run.walls], goals: [...run.goals],
        position: {
          player: run.position.player, crates: [...run.position.crates],
          moves: run.position.moves, pushes: run.position.pushes,
        },
        history: run.history.map(position => ({
          player: position.player, crates: [...position.crates], moves: position.moves, pushes: position.pushes,
        })),
        ui: {
          ...nativeUi,
          // Restarts are new host sessions; pause/resume use the port lifecycle.
          actions: nativeUi.actions.filter(action => DIRECTIONS.includes(action as WarehouseDirection) || action === 'undo'),
          lifecycle: run.phase === 'playing' ? ['pause', 'restart-session']
            : run.phase === 'paused' ? ['resume', 'restart-session'] : ['restart-session'],
        },
      } };
    },
    dispatch(box, action) {
      requireLive(box);
      if (typeof action !== 'string'
        || !(['up', 'down', 'left', 'right', 'undo'] as readonly string[]).includes(action)) {
        return { accepted: false };
      }
      const transition = applyWarehouseAction(box.run, action as WarehouseDirection | 'undo');
      box.run = transition.run;
      return { accepted: transition.event !== 'blocked' && transition.event !== 'ignored' };
    },
    pause(box, paused) {
      requireLive(box);
      box.run = applyWarehouseAction(box.run, paused ? 'pause' : 'resume').run;
    },
    dispose(box) { box.disposed = true; },
  };
}

function decodeTap(action: ReferenceJson, rows: number, columns: number): ReferenceTap | null {
  if (!action || typeof action !== 'object' || Array.isArray(action)
    || Object.keys(action).length !== 3 || action.kind !== 'tap'
    || !Number.isInteger(action.row) || !Number.isInteger(action.column)) return null;
  const row = action.row as number;
  const column = action.column as number;
  return row >= 0 && row < rows && column >= 0 && column < columns ? { kind: 'tap', row, column } : null;
}

function lightGridBinding(layout: LightGridLayout): ReferenceEngineBinding<LightGridBox> {
  return {
    create: () => ({ run: createLightGridRun(layout), disposed: false }),
    observe(box) {
      requireLive(box);
      const run = box.run;
      return { phase: run.phase, view: {
        coreId: 'G02-04', profile: run.layout.profile,
        layout: { rows: [...run.layout.rows], moveBudget: run.layout.moveBudget },
        rows: [...run.rows], moves: run.moves,
        ui: {
          coordinateSpace: 'board', rowCount: run.rows.length, columnCount: run.rows[0].length,
          action: { kind: 'tap', row: 'integer-row', column: 'integer-column' },
          inputEnabled: run.phase === 'playing', remainingMoves: Math.max(0, run.layout.moveBudget - run.moves),
          instructions: 'Tap a cell to toggle it and its orthogonal neighbors.',
          objective: 'Turn every light off within the move budget.',
          outcome: run.phase === 'won' ? 'All lights are off.'
            : run.phase === 'lost' ? 'Move budget exhausted.' : null,
          lifecycle: run.phase === 'playing' ? ['pause', 'restart-session']
            : run.phase === 'paused' ? ['resume', 'restart-session'] : ['restart-session'],
          rewardsGranted: false,
        },
      } };
    },
    dispatch(box, action) {
      requireLive(box);
      const tap = decodeTap(action, box.run.rows.length, box.run.rows[0].length);
      if (!tap) return { accepted: false };
      const before = box.run;
      const after = applyLightGridAction(before, tap);
      box.run = after;
      return { accepted: after.moves !== before.moves || after.phase !== before.phase
        || after.rows.some((row, index) => row !== before.rows[index]) };
    },
    pause(box, paused) {
      requireLive(box);
      box.run = applyLightGridAction(box.run, { kind: paused ? 'pause' : 'resume' });
    },
    dispose(box) { box.disposed = true; },
  };
}

export interface PlayableReferenceOptions {
  coreId: PlayableReferenceCoreId;
  definition: unknown;
  sessionId: string;
  maxCommands?: number;
}

/** Explicit isolated entry: validate -> replay witness -> bind actual rule engine. */
export function createPlayableReferenceSession(options: PlayableReferenceOptions): {
  compiled: CompiledPlayableReference; port: ReferenceSessionPort;
} {
  const compiled = compilePlayableReferenceDefinition(options.coreId, options.definition);
  if (compiled.coreId === 'G02-02') {
    return { compiled, port: createReferenceSessionPort({
      scope: 'isolated-reference-only', coreId: compiled.coreId, sessionId: options.sessionId,
      maxCommands: options.maxCommands, engine: warehouseBinding(compiled.definition),
    }) };
  }
  return { compiled, port: createReferenceSessionPort({
    scope: 'isolated-reference-only', coreId: compiled.coreId, sessionId: options.sessionId,
    maxCommands: options.maxCommands, engine: lightGridBinding(compiled.definition),
  }) };
}
