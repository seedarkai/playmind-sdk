/** G02-03: bounded reference to the existing Mine Signal rules, not a neural model. */
export const PLAYMIND_MINE_SIGNAL_PROFILE = 'playmind-mine-signal-layout-v1' as const;
const SHAPES = [[5, 5, 4], [5, 6, 5], [6, 6, 7], [6, 7, 9]] as const;
const MAX_ACTIONS = 2048;
export interface PlayMindMineSignalLayout {
  profile: typeof PLAYMIND_MINE_SIGNAL_PROFILE;
  rows: string[];
  seed: number;
  moveBudget: number;
}
const integer = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('MINE_OBJECT_REQUIRED');
  return input as Record<string, unknown>;
}
const fields = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && Object.keys(value).every(name => names.includes(name));

export function parsePlayMindMineSignalLayout(input: unknown): PlayMindMineSignalLayout {
  const data = object(input);
  if (!fields(data, ['profile', 'rows', 'seed', 'moveBudget']) || data.profile !== PLAYMIND_MINE_SIGNAL_PROFILE
      || !integer(data.seed, -2147483648, 2147483647) || !integer(data.moveBudget, 1, 512)) {
    throw new Error('MINE_LAYOUT_FIELDS_INVALID');
  }
  if (!Array.isArray(data.rows) || data.rows.length < 5 || data.rows.length > 6
      || data.rows.some(row => typeof row !== 'string' || !/^[.*]{5,7}$/.test(row))) {
    throw new Error('MINE_LAYOUT_ROWS_INVALID');
  }
  const rows = data.rows as string[], width = rows[0].length;
  const shape = SHAPES.find(([height, columns]) => height === rows.length && columns === width);
  if (!shape || rows.some(row => row.length !== width)) throw new Error('MINE_LAYOUT_SHAPE_UNSUPPORTED');
  const mines = rows.join('').split('').filter(cell => cell === '*').length;
  if (mines !== shape[2]) throw new Error('MINE_LAYOUT_DENSITY_UNSUPPORTED');
  // This bounds an omniscient safe-cell clear, not a proof of a no-guess deduction route.
  if (data.moveBudget < rows.length * width - mines) throw new Error('MINE_BUDGET_BELOW_SAFE_CELL_BOUND');
  return { profile: PLAYMIND_MINE_SIGNAL_PROFILE, rows: [...rows], seed: data.seed, moveBudget: data.moveBudget };
}

export function generatePlayMindMineSignalLayout(seed: number, chapter = 0): PlayMindMineSignalLayout {
  if (!integer(seed, -2147483648, 2147483647) || !integer(chapter, 0, 3)) throw new Error('MINE_GENERATOR_INPUT_INVALID');
  const [height, width, mineCount] = SHAPES[chapter], cells = height * width;
  let state = (seed ^ 0x4d494e45) | 0;
  const positions = Array.from({ length: cells }, (_, i) => i);
  for (let i = positions.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    const j = (state >>> 0) % (i + 1);
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }
  const mines = new Set(positions.slice(0, mineCount));
  return parsePlayMindMineSignalLayout({ profile: PLAYMIND_MINE_SIGNAL_PROFILE, seed,
    rows: Array.from({ length: height }, (_, row) => Array.from({ length: width }, (_, col) =>
      mines.has(row * width + col) ? '*' : '.').join('')), moveBudget: cells - mineCount });
}

export interface PlayMindMineSignalCell {
  row: number;
  column: number;
  status: 'covered' | 'flagged' | 'revealed' | 'exploded';
  clue: number | null;
}
export interface PlayMindMineSignalSnapshot {
  coreId: 'G02-03';
  phase: 'playing' | 'paused' | 'won' | 'lost';
  height: number;
  width: number;
  cells: PlayMindMineSignalCell[];
  mines: number;
  flags: number;
  remainingFlags: number;
  moves: number;
  moveBudget: number;
  safeRevealed: number;
  safeTarget: number;
  firstRevealPending: boolean;
  replayActionsRemaining: number;
}
type MineAction = { type: 'reveal' | 'flag'; row: number; column: number };

/** Single local reference session. Layout bytes are not secret from a browser client. */
export class PlayMindMineSignalSession {
  private readonly layout: PlayMindMineSignalLayout;
  private readonly height: number;
  private readonly width: number;
  private readonly mineCount: number;
  private mines: boolean[] = [];
  private revealed: boolean[] = [];
  private flagged: boolean[] = [];
  private actions: MineAction[] = [];
  private moves = 0;
  private first = true;
  private paused = false;
  private exploded = false;

  constructor(input: unknown) {
    this.layout = parsePlayMindMineSignalLayout(input);
    this.height = this.layout.rows.length; this.width = this.layout.rows[0].length;
    this.mineCount = this.layout.rows.join('').split('').filter(cell => cell === '*').length;
    this.reset();
  }
  private reset() {
    this.mines = this.layout.rows.join('').split('').map(cell => cell === '*');
    this.revealed = Array(this.mines.length).fill(false); this.flagged = Array(this.mines.length).fill(false);
    this.actions = []; this.moves = 0; this.first = true; this.paused = false; this.exploded = false;
  }
  private neighbors(index: number): number[] {
    const row = Math.floor(index / this.width), column = index % this.width, result: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr, c = column + dc;
      if ((dr || dc) && r >= 0 && r < this.height && c >= 0 && c < this.width) result.push(r * this.width + c);
    }
    return result;
  }
  private clue(index: number) { return this.neighbors(index).filter(next => this.mines[next]).length; }
  private safeRevealed() { return this.revealed.filter((value, i) => value && !this.mines[i]).length; }
  private protectFirst(index: number) {
    if (!this.mines[index]) return;
    this.mines[index] = false;
    const row = Math.floor(index / this.width), col = index % this.width;
    const value = (this.layout.seed + row * 17 + col * 31) | 0;
    const start = ((value % this.mines.length) + this.mines.length) % this.mines.length;
    for (let offset = 0; offset < this.mines.length; offset++) {
      const next = (start + offset) % this.mines.length;
      if (next !== index && !this.mines[next]) { this.mines[next] = true; return; }
    }
    throw new Error('MINE_FIRST_RELOCATION_UNAVAILABLE');
  }
  private flood(start: number) {
    const queue = [start], queued = new Set(queue);
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      if (this.revealed[index] || this.flagged[index] || this.mines[index]) continue;
      this.revealed[index] = true;
      if (this.clue(index) !== 0) continue;
      for (const next of this.neighbors(index)) if (!queued.has(next)) { queued.add(next); queue.push(next); }
    }
  }
  snapshot(): PlayMindMineSignalSnapshot {
    const safeRevealed = this.safeRevealed(), safeTarget = this.mines.length - this.mineCount;
    const phase = safeRevealed === safeTarget ? 'won' : this.exploded || this.moves >= this.layout.moveBudget
      ? 'lost' : this.paused ? 'paused' : 'playing';
    const flags = this.flagged.filter(Boolean).length;
    return { coreId: 'G02-03', phase, height: this.height, width: this.width,
      cells: this.mines.map((mine, index) => ({ row: Math.floor(index / this.width), column: index % this.width,
        status: this.revealed[index] ? mine ? 'exploded' : 'revealed' : this.flagged[index] ? 'flagged' : 'covered',
        clue: this.revealed[index] ? mine ? -1 : this.clue(index) : null })),
      mines: this.mineCount, flags, remainingFlags: this.mineCount - flags,
      moves: this.moves, moveBudget: this.layout.moveBudget, safeRevealed, safeTarget,
      firstRevealPending: this.first, replayActionsRemaining: MAX_ACTIONS - this.actions.length };
  }
  dispatch(input: unknown) {
    const action = object(input);
    if (['pause', 'resume', 'restart'].includes(action.type as string)) {
      if (!fields(action, ['type'])) throw new Error('MINE_ACTION_FIELDS_INVALID');
    } else if (action.type === 'reveal' || action.type === 'flag') {
      if (!fields(action, ['type', 'row', 'column']) || !integer(action.row, 0, this.height - 1)
          || !integer(action.column, 0, this.width - 1)) throw new Error('MINE_ACTION_CELL_INVALID');
    } else throw new Error('MINE_ACTION_UNAVAILABLE');
    const reply = (accepted: boolean, reason: string) => ({ accepted, reason, snapshot: this.snapshot() });
    if (action.type === 'restart') { this.reset(); return reply(true, 'mine.restarted'); }
    if (action.type === 'resume') {
      if (!this.paused) return reply(false, 'NOT_PAUSED');
      this.paused = false; return reply(true, 'mine.resumed');
    }
    if (this.snapshot().phase !== 'playing') return reply(false, this.paused ? 'PAUSED' : 'TERMINAL');
    if (action.type === 'pause') { this.paused = true; return reply(true, 'mine.paused'); }
    if (this.actions.length >= MAX_ACTIONS) return reply(false, 'REPLAY_LIMIT_RESTART_REQUIRED');
    const row = action.row as number, column = action.column as number, index = row * this.width + column;
    if (this.revealed[index]) return reply(false, 'ALREADY_REVEALED');
    if (action.type === 'flag') {
      if (!this.flagged[index] && this.flagged.filter(Boolean).length >= this.mineCount) return reply(false, 'ALL_FLAGS_USED');
      this.flagged[index] = !this.flagged[index];
    } else {
      if (this.flagged[index]) return reply(false, 'FLAGGED_CELL');
      if (this.first) { this.protectFirst(index); this.first = false; }
      this.moves++;
      if (this.mines[index]) { this.revealed[index] = true; this.exploded = true; }
      else this.flood(index);
    }
    this.actions.push({ type: action.type as 'reveal' | 'flag', row, column });
    const phase = this.snapshot().phase;
    return reply(true, phase === 'won' ? 'mine.won' : phase === 'lost' ? 'mine.lost' : action.type === 'flag' ? 'mine.flag-toggled' : 'mine.revealed');
  }
  /** Debug/local progress only: includes original mine data, never send this as player UI state. */
  save() {
    return { schema: 'playmind-mine-signal-save-v1', layout: structuredClone(this.layout),
      actions: this.actions.map(action => ({ ...action })), paused: this.paused };
  }
  static restore(input: unknown): PlayMindMineSignalSession {
    const data = object(input);
    if (!fields(data, ['schema', 'layout', 'actions', 'paused']) || data.schema !== 'playmind-mine-signal-save-v1'
        || !Array.isArray(data.actions) || data.actions.length > MAX_ACTIONS || typeof data.paused !== 'boolean') {
      throw new Error('MINE_SAVE_INVALID');
    }
    const session = new PlayMindMineSignalSession(data.layout);
    for (const inputAction of data.actions) {
      const action = object(inputAction);
      if (action.type !== 'flag' && action.type !== 'reveal') throw new Error('MINE_SAVE_ACTION_INVALID');
      if (!session.dispatch(action).accepted) throw new Error('MINE_SAVE_REPLAY_INVALID');
    }
    if (data.paused && session.snapshot().phase !== 'playing') throw new Error('MINE_SAVE_PAUSE_INVALID');
    session.paused = data.paused; return session;
  }
}

export function playMindMineSignalUi(snapshot: PlayMindMineSignalSnapshot, mode: 'reveal' | 'flag' = 'reveal') {
  if (mode !== 'reveal' && mode !== 'flag') throw new Error('MINE_UI_MODE_INVALID');
  return {
    profile: 'playmind-mine-signal-reference-ui-v1', title: 'Mine Signal', mode, outcome: snapshot.phase,
    hud: { revealed: snapshot.safeRevealed, target: snapshot.safeTarget, remainingFlags: snapshot.remainingFlags,
      moves: snapshot.moves, moveBudget: snapshot.moveBudget },
    cells: snapshot.cells.map(cell => ({ ...cell,
      label: cell.status === 'covered' ? 'Covered cell' : cell.status === 'flagged' ? 'Flagged cell'
        : cell.status === 'exploded' ? 'Mine hit' : `Safe cell, ${cell.clue} adjacent mines`,
      action: { type: mode, row: cell.row, column: cell.column },
      enabled: snapshot.phase === 'playing' && snapshot.replayActionsRemaining > 0
        && (cell.status === 'covered' || mode === 'flag' && cell.status === 'flagged'),
    })),
    tutorial: ['Only the first revealed cell is protected; its neighbors are not guaranteed safe.',
      'Numbers count mines in the eight neighboring cells.', 'Flags protect cells from reveal and are limited by the mine count.',
      'Clear every safe cell to win; hitting a mine loses. Some layouts may require guessing.'],
    victory: 'all-safe-cells-revealed', failure: 'mine-hit-or-reveal-budget-exhausted',
    noGuessSolvabilityProved: false, rewardsGranted: false, appAdmission: 'not-evaluated',
  };
}
