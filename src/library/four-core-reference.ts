/** Four-core reference assembly. Portable v2 kernels are NOT native APK parity claims. */
import { createHmac, randomBytes } from 'node:crypto';
import { compilePlayableReferenceDefinition, createPlayableReferenceSession } from './playable-reference-ports';
import {
  ReferenceEngineBinding, ReferenceJson, ReferencePhase, ReferenceSessionPort, createReferenceSessionPort,
} from './reference-session-port';

export type FourCoreId = 'G02-01' | 'G02-02' | 'G02-03' | 'G02-04';
export const FOUR_REFERENCE_CORE_IDS: readonly FourCoreId[] = ['G02-01', 'G02-02', 'G02-03', 'G02-04'];
export interface FourCoreArtifact {
  readonly coreId: FourCoreId;
  readonly definition: ReferenceJson;
  readonly witness: readonly ReferenceJson[];
  readonly executionVersion: string;
  readonly nativeAdmission: false;
}
const issued = new WeakSet<object>();

export function referenceObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    || Object.getOwnPropertySymbols(value).length) throw new Error('reference-object');
  const actual = Object.keys(value);
  if (actual.length !== keys.length || !keys.every(key => actual.includes(key))) throw new Error('reference-keys');
  for (const key of actual) {
    if (!Object.prototype.hasOwnProperty.call(Object.getOwnPropertyDescriptor(value, key)!, 'value')) {
      throw new Error('reference-accessor');
    }
  }
  return value as Record<string, unknown>;
}

export function copyReferenceValue(input: unknown): ReferenceJson {
  const active = new Set<object>();
  let nodes = 0;
  function copy(value: unknown, depth: number): ReferenceJson {
    if (++nodes > 8192 || depth > 16) throw new Error('reference-value-limit');
    if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
    if (typeof value === 'string' && value.length <= 32768) return value;
    if (!value || typeof value !== 'object' || active.has(value)) throw new Error('reference-value');
    active.add(value);
    try {
      if (Array.isArray(value)) {
        if (value.length > 4096) throw new Error('reference-array-limit');
        const result: ReferenceJson[] = [];
        for (let index = 0; index < value.length; index++) {
          const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
          if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) throw new Error('reference-array-item');
          result.push(copy(descriptor.value, depth + 1));
        }
        return result;
      }
      if (![Object.prototype, null].includes(Object.getPrototypeOf(value))
        || Object.getOwnPropertySymbols(value).length) throw new Error('reference-value-prototype');
      const keys = Object.keys(value).sort();
      if (keys.length > 128) throw new Error('reference-value-keys');
      const result: { [key: string]: ReferenceJson } = Object.create(null);
      for (const key of keys) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
        if (key.length > 128 || ['__proto__', 'prototype', 'constructor'].includes(key)
          || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) throw new Error('reference-value-key');
        result[key] = copy(descriptor.value, depth + 1);
      }
      return result;
    } finally { active.delete(value); }
  }
  const result = copy(input, 0);
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 65536) throw new Error('reference-value-bytes');
  return result;
}
function freezeValue<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeValue(child);
    Object.freeze(value);
  }
  return value;
}
function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}
function actionObject(value: ReferenceJson, keys: string[]): Record<string, unknown> | null {
  try { return referenceObject(value, keys); } catch { return null; }
}

interface SlideLayout { profile: string; patternMode: number; tiles: number[]; moveBudget: number; solution: number[] }
interface SlideState { tiles: number[]; moves: number; phase: ReferencePhase; history: Array<{ tiles: number[]; moves: number }> }
const SLIDE_PROFILE = 'playmind-sliding-reference-layout-v2';
const MINE_PROFILE = 'playmind-mine-reference-layout-v2';
function slideTarget(mode: number): number[] {
  const order: number[] = [];
  if (mode === 0) for (let index = 0; index < 16; index++) order.push(index);
  else if (mode === 1) {
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) order.push(row * 4 + (row % 2 ? 3 - col : col));
  } else {
    let top = 0, bottom = 3, left = 0, right = 3;
    while (top <= bottom && left <= right) {
      for (let col = left; col <= right; col++) order.push(top * 4 + col);
      top++;
      for (let row = top; row <= bottom; row++) order.push(row * 4 + right);
      right--;
      if (top <= bottom) { for (let col = right; col >= left; col--) order.push(bottom * 4 + col); bottom--; }
      if (left <= right) { for (let row = bottom; row >= top; row--) order.push(row * 4 + left); left++; }
    }
  }
  const result = new Array<number>(16);
  order.forEach((cell, index) => { result[cell] = (index + 1) % 16; });
  return result;
}
function slideState(layout: SlideLayout): SlideState { return { tiles: [...layout.tiles], moves: 0, phase: 'playing', history: [] }; }
function slideMove(state: SlideState, layout: SlideLayout, direction: number): boolean {
  if (state.phase !== 'playing' || !integer(direction, 0, 3)) return false;
  const empty = state.tiles.indexOf(0), row = Math.floor(empty / 4), col = empty % 4;
  const nextRow = row + (direction === 2 ? -1 : direction === 3 ? 1 : 0);
  const nextCol = col + (direction === 0 ? -1 : direction === 1 ? 1 : 0);
  if (nextRow < 0 || nextRow > 3 || nextCol < 0 || nextCol > 3) return false;
  state.history.push({ tiles: [...state.tiles], moves: state.moves });
  if (state.history.length > 64) state.history.shift();
  const next = nextRow * 4 + nextCol;
  [state.tiles[empty], state.tiles[next]] = [state.tiles[next], state.tiles[empty]];
  state.moves++;
  state.phase = state.tiles.every((tile, index) => tile === slideTarget(layout.patternMode)[index])
    ? 'won' : state.moves >= layout.moveBudget ? 'lost' : 'playing';
  return true;
}
function parseSlide(input: unknown): SlideLayout {
  const value = referenceObject(copyReferenceValue(input), ['profile', 'patternMode', 'tiles', 'moveBudget', 'solution']);
  if (value.profile !== SLIDE_PROFILE || !integer(value.patternMode, 0, 2) || !integer(value.moveBudget, 1, 512)
    || !Array.isArray(value.tiles) || value.tiles.length !== 16 || !value.tiles.every(tile => integer(tile, 0, 15))
    || new Set(value.tiles).size !== 16 || !Array.isArray(value.solution) || !value.solution.length
    || value.solution.length > value.moveBudget || !value.solution.every(direction => integer(direction, 0, 3))) throw new Error('reference-slide-layout');
  const layout: SlideLayout = { profile: SLIDE_PROFILE, patternMode: value.patternMode, tiles: [...value.tiles], moveBudget: value.moveBudget, solution: [...value.solution] };
  if (layout.tiles.every((tile, index) => tile === slideTarget(layout.patternMode)[index])) throw new Error('reference-slide-initial-terminal');
  const state = slideState(layout);
  for (const direction of layout.solution) if (!slideMove(state, layout, direction)) throw new Error('reference-slide-witness');
  if (state.phase !== 'won') throw new Error('reference-slide-witness');
  return layout;
}
function slideBinding(layout: SlideLayout): ReferenceEngineBinding<SlideState> {
  return {
    create: () => slideState(layout),
    observe(state) { return { phase: state.phase, view: {
      coreId: 'G02-01', executionVersion: 'portable-sliding-v2', tiles: [...state.tiles], target: slideTarget(layout.patternMode),
      moves: state.moves, moveBudget: layout.moveBudget, history: state.history.map(item => ({ tiles: [...item.tiles], moves: item.moves })),
      ui: { gridRows: 4, gridColumns: 4, inputEnabled: state.phase === 'playing', undoAvailable: state.phase === 'playing' && !!state.history.length,
        directionSpace: 'empty-cell-left-right-up-down', undoDepth: 64, rewardsGranted: false },
    } }; },
    dispatch(state, action) {
      if (state.phase !== 'playing') return { accepted: false };
      const undo = actionObject(action, ['kind']);
      if (undo?.kind === 'undo') {
        const previous = state.history.pop();
        if (!previous) return { accepted: false };
        state.tiles = [...previous.tiles]; state.moves = previous.moves; return { accepted: true };
      }
      const slide = actionObject(action, ['kind', 'direction']);
      if (slide?.kind === 'slide' && integer(slide.direction, 0, 3)) return { accepted: slideMove(state, layout, slide.direction) };
      const tap = actionObject(action, ['kind', 'tileIndex']);
      if (tap?.kind !== 'tap' || !integer(tap.tileIndex, 0, 15)) return { accepted: false };
      const empty = state.tiles.indexOf(0), delta = tap.tileIndex - empty;
      const direction = delta === -1 && Math.floor(tap.tileIndex / 4) === Math.floor(empty / 4) ? 0
        : delta === 1 && Math.floor(tap.tileIndex / 4) === Math.floor(empty / 4) ? 1 : delta === -4 ? 2 : delta === 4 ? 3 : -1;
      return { accepted: slideMove(state, layout, direction) };
    },
    pause(state, paused) { if (state.phase === 'playing' || state.phase === 'paused') state.phase = paused ? 'paused' : 'playing'; },
    dispose(state) { state.tiles = []; state.history = []; },
  };
}

interface MineLayout { profile: string; rows: string[]; seed: number; moveBudget: number }
interface MineState { mines: boolean[]; revealed: boolean[]; flags: boolean[]; first: boolean; moves: number; phase: ReferencePhase; exploded: number | null }
function mineState(layout: MineLayout): MineState {
  const mines = layout.rows.join('').split('').map(cell => cell === '*');
  return { mines, revealed: mines.map(() => false), flags: mines.map(() => false), first: true, moves: 0, phase: 'playing', exploded: null };
}
function neighbors(cell: number, rows: number, cols: number): number[] {
  const result: number[] = [], row = Math.floor(cell / cols), col = cell % cols;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const r = row + dr, c = col + dc;
    if ((dr || dc) && r >= 0 && r < rows && c >= 0 && c < cols) result.push(r * cols + c);
  }
  return result;
}
function mineClue(state: MineState, layout: MineLayout, cell: number): number {
  return neighbors(cell, layout.rows.length, layout.rows[0].length).filter(index => state.mines[index]).length;
}
function revealMine(state: MineState, layout: MineLayout, cell: number): boolean {
  if (state.phase !== 'playing' || state.flags[cell] || state.revealed[cell]) return false;
  const cols = layout.rows[0].length;
  if (state.first) {
    if (state.mines[cell]) {
      const mixed = (layout.seed + Math.imul(Math.floor(cell / cols), 17) + Math.imul(cell % cols, 31)) | 0;
      const start = ((mixed % state.mines.length) + state.mines.length) % state.mines.length;
      let destination = -1;
      for (let offset = 0; offset < state.mines.length; offset++) {
        const candidate = (start + offset) % state.mines.length;
        if (candidate !== cell && !state.mines[candidate]) { destination = candidate; break; }
      }
      if (destination < 0) throw new Error('reference-mine-relocation');
      state.mines[cell] = false; state.mines[destination] = true;
    }
    state.first = false;
  }
  state.moves++;
  if (state.mines[cell]) { state.revealed[cell] = true; state.exploded = cell; state.phase = 'lost'; return true; }
  const queue = [cell];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (state.revealed[current] || state.flags[current] || state.mines[current]) continue;
    state.revealed[current] = true;
    if (mineClue(state, layout, current) === 0) {
      for (const adjacent of neighbors(current, layout.rows.length, cols)) {
        if (!state.revealed[adjacent] && !state.mines[adjacent] && !queue.includes(adjacent)) queue.push(adjacent);
      }
    }
  }
  state.phase = state.mines.every((mine, index) => mine || state.revealed[index]) ? 'won'
    : state.moves >= layout.moveBudget ? 'lost' : 'playing';
  return true;
}
function parseMine(input: unknown): MineLayout {
  const value = referenceObject(copyReferenceValue(input), ['profile', 'rows', 'seed', 'moveBudget']);
  if (value.profile !== MINE_PROFILE || !Array.isArray(value.rows) || !value.rows.every(row => typeof row === 'string')
    || !integer(value.seed, -2147483648, 2147483647) || !integer(value.moveBudget, 1, 512)) throw new Error('reference-mine-layout');
  const rows = value.rows as string[], width = rows[0]?.length ?? 0;
  const shapes: Record<string, number> = { '5x5': 4, '5x6': 5, '6x6': 7, '6x7': 9 };
  const count = shapes[rows.length + 'x' + width];
  if (!count || !rows.every(row => row.length === width && /^[.*]+$/.test(row))
    || rows.join('').split('').filter(cell => cell === '*').length !== count
    || value.moveBudget < rows.length * width - count) throw new Error('reference-mine-shape');
  return { profile: MINE_PROFILE, rows: [...rows], seed: value.seed, moveBudget: value.moveBudget };
}
function mineWitness(layout: MineLayout): ReferenceJson[] {
  const state = mineState(layout), result: ReferenceJson[] = [];
  for (let cell = 0; cell < state.mines.length && state.phase === 'playing'; cell++) {
    if (cell !== 0 && (state.mines[cell] || state.revealed[cell])) continue;
    if (!revealMine(state, layout, cell)) throw new Error('reference-mine-witness');
    result.push({ kind: 'reveal', row: Math.floor(cell / layout.rows[0].length), column: cell % layout.rows[0].length });
  }
  // A relocated first-click mine may be earlier than the loop cursor; visit any remainder.
  for (let cell = 0; cell < state.mines.length && state.phase === 'playing'; cell++) {
    if (!state.mines[cell] && !state.revealed[cell]) {
      revealMine(state, layout, cell);
      result.push({ kind: 'reveal', row: Math.floor(cell / layout.rows[0].length), column: cell % layout.rows[0].length });
    }
  }
  if (state.phase !== 'won') throw new Error('reference-mine-witness');
  return result;
}
function mineBinding(layout: MineLayout): ReferenceEngineBinding<MineState> {
  // A keyed integrity commitment detects hidden-state divergence without exposing
  // a cheap unkeyed brute-force oracle for the unrevealed board in client views.
  const key = randomBytes(32);
  return {
    create: () => mineState(layout),
    observe(state) {
      const cols = layout.rows[0].length;
      const visible = layout.rows.map((_, row) => Array.from({ length: cols }, (_, col) => {
        const cell = row * cols + col;
        if (state.revealed[cell]) return state.mines[cell] ? 'X' : String(mineClue(state, layout, cell));
        if (state.flags[cell]) return 'F';
        return state.phase === 'lost' && state.mines[cell] ? '*' : '?';
      }).join(''));
      return { phase: state.phase, view: {
        coreId: 'G02-03', executionVersion: 'portable-mine-v2', rows: visible, moves: state.moves,
        moveBudget: layout.moveBudget, flagCount: state.flags.filter(Boolean).length,
        mineCount: state.mines.filter(Boolean).length,
        integrity: createHmac('sha256', key).update(JSON.stringify(state)).digest('hex'),
        ui: { gridRows: layout.rows.length, gridColumns: cols, actions: ['reveal', 'flag'],
          inputEnabled: state.phase === 'playing', firstRevealProtected: state.first, rewardsGranted: false },
      } };
    },
    dispatch(state, action) {
      const input = actionObject(action, ['kind', 'row', 'column']);
      if (!input || state.phase !== 'playing' || !integer(input.row, 0, layout.rows.length - 1)
        || !integer(input.column, 0, layout.rows[0].length - 1)) return { accepted: false };
      const cell = input.row * layout.rows[0].length + input.column;
      if (input.kind === 'reveal') return { accepted: revealMine(state, layout, cell) };
      if (input.kind !== 'flag' || state.revealed[cell]) return { accepted: false };
      if (!state.flags[cell] && state.flags.filter(Boolean).length >= state.mines.filter(Boolean).length) return { accepted: false };
      state.flags[cell] = !state.flags[cell]; return { accepted: true };
    },
    pause(state, paused) { if (state.phase === 'playing' || state.phase === 'paused') state.phase = paused ? 'paused' : 'playing'; },
    dispose(state) { state.mines = []; state.revealed = []; state.flags = []; },
  };
}

export function compileFourCoreReferenceDefinition(coreId: FourCoreId, input: unknown): FourCoreArtifact {
  let definition: ReferenceJson, witness: ReferenceJson[], executionVersion: string;
  if (coreId === 'G02-02' || coreId === 'G02-04') {
    const compiled = compilePlayableReferenceDefinition(coreId, copyReferenceValue(input));
    definition = copyReferenceValue(compiled.definition); witness = compiled.witness.map(item => copyReferenceValue(item));
    executionVersion = 'existing-reference-v1';
  } else if (coreId === 'G02-01') {
    const layout = parseSlide(input); definition = copyReferenceValue(layout);
    witness = layout.solution.map(direction => ({ kind: 'slide', direction })); executionVersion = 'portable-sliding-v2';
  } else if (coreId === 'G02-03') {
    const layout = parseMine(input); definition = copyReferenceValue(layout); witness = mineWitness(layout); executionVersion = 'portable-mine-v2';
  } else throw new Error('reference-core-unknown');
  const result = freezeValue<FourCoreArtifact>({ coreId, definition, witness, executionVersion, nativeAdmission: false });
  issued.add(result); return result;
}
export function openFourCoreReferenceArtifact(compiled: FourCoreArtifact, sessionId: string, maxCommands?: number): ReferenceSessionPort {
  if (!issued.has(compiled)) throw new Error('reference-artifact-not-issued');
  if (compiled.coreId === 'G02-02' || compiled.coreId === 'G02-04') {
    return createPlayableReferenceSession({ coreId: compiled.coreId, definition: compiled.definition, sessionId, maxCommands }).port;
  }
  if (compiled.coreId === 'G02-01') return createReferenceSessionPort({
    scope: 'isolated-reference-only', coreId: compiled.coreId, sessionId, maxCommands, engine: slideBinding(parseSlide(compiled.definition)),
  });
  return createReferenceSessionPort({
    scope: 'isolated-reference-only', coreId: compiled.coreId, sessionId, maxCommands, engine: mineBinding(parseMine(compiled.definition)),
  });
}
export function createFourCoreReferenceSession(options: { coreId: FourCoreId; definition: unknown; sessionId: string; maxCommands?: number }): {
  compiled: FourCoreArtifact; port: ReferenceSessionPort;
} {
  const compiled = compileFourCoreReferenceDefinition(options.coreId, options.definition);
  return { compiled, port: openFourCoreReferenceArtifact(compiled, options.sessionId, options.maxCommands) };
}

export function fourCoreDefinitionSchema(coreId: FourCoreId): ReferenceJson {
  const integerSchema = { type: 'integer', minimum: 1, maximum: 512 };
  if (coreId === 'G02-01') return {
    type: 'object', additionalProperties: false, required: ['profile', 'patternMode', 'tiles', 'moveBudget', 'solution'], properties: {
      profile: { const: SLIDE_PROFILE }, patternMode: { type: 'integer', minimum: 0, maximum: 2 }, moveBudget: integerSchema,
      tiles: { type: 'array', minItems: 16, maxItems: 16, uniqueItems: true, items: { type: 'integer', minimum: 0, maximum: 15 } },
      solution: { type: 'array', minItems: 1, maxItems: 512, items: { type: 'integer', minimum: 0, maximum: 3 } },
    },
  };
  const warehouse = coreId === 'G02-02', mine = coreId === 'G02-03';
  const properties: { [key: string]: ReferenceJson } = {
    profile: { const: warehouse ? 'playmind-warehouse-layout-v1' : mine ? MINE_PROFILE : 'playmind-light-grid-layout-v1' },
    rows: { type: 'array', minItems: warehouse || mine ? 5 : 3, maxItems: warehouse ? 9 : 6,
      items: { type: 'string', minLength: warehouse || mine ? 5 : 3, maxLength: warehouse ? 9 : mine ? 7 : 6,
        pattern: warehouse ? '^[# .$@*+]+$' : mine ? '^[.*]+$' : '^[01]+$' } },
    moveBudget: integerSchema,
  };
  if (mine) properties.seed = { type: 'integer', minimum: -2147483648, maximum: 2147483647 };
  return { type: 'object', additionalProperties: false, required: mine ? ['profile', 'rows', 'seed', 'moveBudget'] : ['profile', 'rows', 'moveBudget'], properties };
}
export function fourCoreInstructions(coreId: FourCoreId): string {
  if (coreId === 'G02-01') return 'Portable sliding v2: 4x4 tiles 0..15, 0 is empty; patternMode 0 ascending, 1 row snake, 2 clockwise spiral. '
    + 'Targets assign 1..15 then 0 along that order. solution moves EMPTY cell: 0 left, 1 right, 2 up, 3 down. Supply a nonterminal board and a legal winning solution within budget.';
  if (coreId === 'G02-03') return 'Portable mines v2: choose 5x5/4, 5x6/5, 6x6/7 or 6x7/9 cells/mines, . safe and * mine. '
    + 'seed is int32; moveBudget must be at least safe-cell count and at most 512. Only first actual reveal is protected; flag limit equals mine count. Not a no-guess puzzle guarantee.';
  if (coreId === 'G02-02') return 'Warehouse: 5..9 rectangular board, # closed border, one @/+ player, 1..3 $/* crates, matching ./+/\u002a goals, spaces floor. Must be solvable in budget without rule changes.';
  return 'Light grid: rectangular 3..6 binary rows, at least one light on. Taps toggle self and orthogonal neighbors. Canonical GF(2) solution must fit budget.';
}
