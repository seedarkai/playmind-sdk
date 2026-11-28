/** G02-01 reference profile. No network, neural inference, rewards or App admission. */
export const PLAYMIND_SLIDING_PROFILE = 'playmind-sliding-puzzle-layout-v1' as const;
export type SlidingDirection = 0 | 1 | 2 | 3;
export type SlidingPattern = 0 | 1 | 2;
export interface PlayMindSlidingLayout {
  profile: typeof PLAYMIND_SLIDING_PROFILE;
  patternMode: SlidingPattern;
  tiles: number[];
  moveBudget: number;
  solution: SlidingDirection[];
}
const TARGETS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0],
  [1, 2, 3, 4, 8, 7, 6, 5, 9, 10, 11, 12, 15, 14, 13, 0],
  [1, 2, 3, 4, 12, 13, 14, 5, 11, 0, 15, 6, 10, 9, 8, 7],
];
const DIRECTIONS = ['left', 'right', 'up', 'down'] as const;
const PATTERNS = ['ascending', 'snake', 'spiral'] as const;
const opposite = (direction: SlidingDirection) => (direction ^ 1) as SlidingDirection;
const complete = (board: readonly number[], mode: SlidingPattern) => board.every((tile, i) => tile === TARGETS[mode][i]);
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const fields = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && Object.keys(value).every(key => names.includes(key));
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('SLIDING_OBJECT_REQUIRED');
  return value as Record<string, unknown>;
}
function neighbor(blank: number, direction: SlidingDirection): number {
  const row = Math.floor(blank / 4), col = blank % 4;
  const r = row + (direction === 2 ? -1 : direction === 3 ? 1 : 0);
  const c = col + (direction === 0 ? -1 : direction === 1 ? 1 : 0);
  return r < 0 || r >= 4 || c < 0 || c >= 4 ? -1 : r * 4 + c;
}
function shift(board: number[], direction: SlidingDirection): boolean {
  const blank = board.indexOf(0), next = neighbor(blank, direction);
  if (next < 0) return false;
  [board[blank], board[next]] = [board[next], board[blank]];
  return true;
}

/** Exact data-only layout with a replayable bounded solution witness, not just parity. */
export function parsePlayMindSlidingLayout(input: unknown): PlayMindSlidingLayout {
  const data = object(input);
  if (!fields(data, ['profile', 'patternMode', 'tiles', 'moveBudget', 'solution'])
      || data.profile !== PLAYMIND_SLIDING_PROFILE || !integer(data.patternMode, 0, 2)
      || !integer(data.moveBudget, 1, 512)) throw new Error('SLIDING_LAYOUT_FIELDS_INVALID');
  if (!Array.isArray(data.tiles) || data.tiles.length !== 16
      || data.tiles.some(tile => !integer(tile, 0, 15)) || new Set(data.tiles).size !== 16) {
    throw new Error('SLIDING_TILES_INVALID');
  }
  if (!Array.isArray(data.solution) || data.solution.length < 1 || data.solution.length > data.moveBudget
      || data.solution.some(direction => !integer(direction, 0, 3))) throw new Error('SLIDING_WITNESS_INVALID');
  const mode = data.patternMode as SlidingPattern;
  const tiles = [...data.tiles] as number[];
  if (complete(tiles, mode)) throw new Error('SLIDING_INITIAL_TERMINAL');
  const board = [...tiles];
  const solution = [...data.solution] as SlidingDirection[];
  for (let i = 0; i < solution.length; i++) {
    if (!shift(board, solution[i])) throw new Error('SLIDING_WITNESS_ILLEGAL_MOVE');
    if (complete(board, mode) && i !== solution.length - 1) throw new Error('SLIDING_WITNESS_AFTER_GOAL');
  }
  if (!complete(board, mode)) throw new Error('SLIDING_WITNESS_DOES_NOT_SOLVE');
  return { profile: PLAYMIND_SLIDING_PROFILE, patternMode: mode, tiles,
    moveBudget: data.moveBudget, solution };
}

/** Uses the native engine's seed hash/xorshift/move convention. Cross-language parity is untested. */
export function generatePlayMindSlidingLayout(seed: string, patternMode: SlidingPattern = 0,
  difficulty: 'introductory' | 'standard' | 'expert' = 'standard'): PlayMindSlidingLayout {
  if (typeof seed !== 'string' || seed.length < 1 || seed.length > 128 || /[\u0000-\u001f\u007f]/.test(seed)
      || !integer(patternMode, 0, 2) || !['introductory', 'standard', 'expert'].includes(difficulty)) {
    throw new Error('SLIDING_GENERATOR_INPUT_INVALID');
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (Math.imul(hash, 31) + seed.charCodeAt(i)) | 0;
  let state = (hash ^ 0x51de4a7) | 1;
  const next = () => {
    let x = state; x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    state = x === 0 ? 0x51de4a7 : x;
    return (state & 0x7fffffff) % 4;
  };
  const board = [...TARGETS[patternMode]];
  const inverse: SlidingDirection[] = [];
  const attempts = difficulty === 'introductory' ? 12 : difficulty === 'expert' ? 144 : 48;
  let previous: SlidingDirection | null = null;
  for (let i = 0; i < attempts; i++) {
    let direction = next() as SlidingDirection;
    if (previous !== null && direction === opposite(previous)) direction = ((direction + 1) & 3) as SlidingDirection;
    if (shift(board, direction)) { inverse.unshift(opposite(direction)); previous = direction; }
  }
  if (complete(board, patternMode)) {
    for (const direction of [0, 1, 2, 3] as SlidingDirection[]) {
      if (shift(board, direction)) { inverse.unshift(opposite(direction)); break; }
    }
  }
  const replay = [...board], solution: SlidingDirection[] = [];
  for (const direction of inverse) {
    shift(replay, direction); solution.push(direction);
    if (complete(replay, patternMode)) break;
  }
  return parsePlayMindSlidingLayout({ profile: PLAYMIND_SLIDING_PROFILE, patternMode,
    tiles: board, moveBudget: Math.min(512, Math.max(24, solution.length * 3)), solution });
}

export interface PlayMindSlidingSnapshot {
  coreId: 'G02-01';
  phase: 'playing' | 'paused' | 'won' | 'lost';
  patternMode: SlidingPattern;
  tiles: number[];
  target: number[];
  blankIndex: number;
  moves: number;
  moveBudget: number;
  remainingMoves: number;
  correctTiles: number;
  hintVisible: boolean;
  hintTileIndex: number | null;
  legalTileIndices: number[];
  undoAvailable: boolean;
}
interface SlidingFrame { tiles: number[]; solution: SlidingDirection[]; hint: boolean }

export class PlayMindSlidingSession {
  private readonly layout: PlayMindSlidingLayout;
  private tiles: number[];
  private solution: SlidingDirection[];
  private actions: SlidingDirection[] = [];
  private history: SlidingFrame[] = [];
  private paused = false;
  private hint = false;

  constructor(input: unknown) {
    this.layout = parsePlayMindSlidingLayout(input);
    this.tiles = [...this.layout.tiles]; this.solution = [...this.layout.solution];
  }

  snapshot(): PlayMindSlidingSnapshot {
    const won = complete(this.tiles, this.layout.patternMode);
    const phase = won ? 'won' : this.actions.length >= this.layout.moveBudget ? 'lost' : this.paused ? 'paused' : 'playing';
    const blank = this.tiles.indexOf(0);
    const hintIndex = this.solution.length ? neighbor(blank, this.solution[0]) : -1;
    return {
      coreId: 'G02-01', phase, patternMode: this.layout.patternMode,
      tiles: [...this.tiles], target: [...TARGETS[this.layout.patternMode]], blankIndex: blank,
      moves: this.actions.length, moveBudget: this.layout.moveBudget,
      remainingMoves: Math.max(0, this.layout.moveBudget - this.actions.length),
      correctTiles: this.tiles.reduce((count, tile, i) => count + Number(tile !== 0 && tile === TARGETS[this.layout.patternMode][i]), 0),
      hintVisible: this.hint, hintTileIndex: phase === 'playing' && this.hint && hintIndex >= 0 ? hintIndex : null,
      legalTileIndices: phase === 'playing' ? ([0, 1, 2, 3] as SlidingDirection[]).map(d => neighbor(blank, d)).filter(i => i >= 0) : [],
      undoAvailable: !this.paused && this.history.length > 0,
    };
  }

  dispatch(input: unknown) {
    const action = object(input);
    const controls = ['pause', 'resume', 'restart', 'hint', 'undo'];
    if (controls.includes(action.type as string)) {
      if (!fields(action, ['type'])) throw new Error('SLIDING_ACTION_FIELDS_INVALID');
    } else if (action.type === 'slide') {
      if (!fields(action, ['type', 'direction']) || !integer(action.direction, 0, 3)) throw new Error('SLIDING_DIRECTION_INVALID');
    } else if (action.type === 'tap') {
      if (!fields(action, ['type', 'tileIndex']) || !integer(action.tileIndex, 0, 15)) throw new Error('SLIDING_TILE_INDEX_INVALID');
    } else throw new Error('SLIDING_ACTION_UNAVAILABLE');
    const reject = (reason: string) => ({ accepted: false, reason, snapshot: this.snapshot() });
    const accept = (event: string) => ({ accepted: true, reason: event, snapshot: this.snapshot() });
    const before = this.snapshot();
    if (action.type === 'restart') {
      this.tiles = [...this.layout.tiles]; this.solution = [...this.layout.solution];
      this.actions = []; this.history = []; this.paused = false; this.hint = false;
      return accept('puzzle.restarted');
    }
    if (action.type === 'resume') {
      if (!this.paused) return reject('NOT_PAUSED');
      this.paused = false; return accept('puzzle.resumed');
    }
    if (action.type === 'pause') {
      if (before.phase !== 'playing') return reject('NOT_PLAYING');
      this.paused = true; return accept('puzzle.paused');
    }
    if (this.paused) return reject('PAUSED');
    if (action.type === 'undo') {
      const frame = this.history.pop();
      if (!frame) return reject('NO_HISTORY');
      this.tiles = frame.tiles; this.solution = frame.solution; this.hint = frame.hint;
      this.actions.pop(); return accept('puzzle.undone');
    }
    if (before.phase !== 'playing') return reject('TERMINAL');
    if (action.type === 'hint') { this.hint = !this.hint; return accept('puzzle.hint-toggled'); }
    let direction = action.direction as SlidingDirection;
    if (action.type === 'tap') {
      const found = ([0, 1, 2, 3] as SlidingDirection[]).find(d => neighbor(before.blankIndex, d) === action.tileIndex);
      if (found === undefined) return reject('NON_ADJACENT_TILE');
      direction = found;
    }
    if (neighbor(before.blankIndex, direction) < 0) return reject('OUTSIDE_BOARD');
    this.history.push({ tiles: [...this.tiles], solution: [...this.solution], hint: this.hint });
    shift(this.tiles, direction); this.actions.push(direction);
    if (this.solution[0] === direction) this.solution.shift(); else this.solution.unshift(opposite(direction));
    const after = this.snapshot();
    return accept(after.phase === 'won' ? 'puzzle.won' : after.phase === 'lost' ? 'puzzle.lost' : 'puzzle.slid');
  }

  /** Untrusted local progress, reconstructed by legal replay; not a settlement receipt. */
  save() {
    return { schema: 'playmind-sliding-save-v1', layout: structuredClone(this.layout),
      actions: [...this.actions], paused: this.paused, hintVisible: this.hint };
  }

  static restore(input: unknown): PlayMindSlidingSession {
    const data = object(input);
    if (!fields(data, ['schema', 'layout', 'actions', 'paused', 'hintVisible'])
        || data.schema !== 'playmind-sliding-save-v1' || !Array.isArray(data.actions) || data.actions.length > 512
        || data.actions.some(d => !integer(d, 0, 3)) || typeof data.paused !== 'boolean'
        || typeof data.hintVisible !== 'boolean') throw new Error('SLIDING_SAVE_INVALID');
    const session = new PlayMindSlidingSession(data.layout);
    for (const direction of data.actions) {
      if (!session.dispatch({ type: 'slide', direction }).accepted) throw new Error('SLIDING_SAVE_REPLAY_INVALID');
    }
    if (data.paused && session.snapshot().phase !== 'playing') throw new Error('SLIDING_SAVE_PAUSE_INVALID');
    session.paused = data.paused; session.hint = data.hintVisible;
    return session;
  }
}

export function playMindSlidingUi(snapshot: PlayMindSlidingSnapshot) {
  return {
    profile: 'playmind-sliding-reference-ui-v1',
    title: 'Signal Slide', pattern: PATTERNS[snapshot.patternMode], outcome: snapshot.phase,
    hud: { moves: snapshot.moves, remainingMoves: snapshot.remainingMoves, correct: snapshot.correctTiles, target: 15 },
    cells: snapshot.tiles.map((tile, tileIndex) => ({
      tileIndex, tile, label: tile ? `Tile ${tile}` : 'Empty cell',
      action: { type: 'tap', tileIndex }, enabled: snapshot.legalTileIndices.includes(tileIndex),
      highlighted: snapshot.hintTileIndex === tileIndex,
    })),
    directionalControls: DIRECTIONS.map((label, direction) => ({ label, action: { type: 'slide', direction } })),
    tutorial: ['Move a tile next to the empty cell.', 'Match the selected target pattern.',
      'Hint shows a replayable path; it is not an optimal solution.', 'Solving on the last allowed move wins.'],
    victory: 'all-tiles-equal-target', failure: 'move-budget-exhausted-before-victory',
    rewardsGranted: false, appAdmission: 'not-evaluated',
  };
}
