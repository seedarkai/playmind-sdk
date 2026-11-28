import { createHash } from 'node:crypto';

export const LIGHT_GRID_PROFILE = 'playmind-light-grid-layout-v1';
export const LIGHT_GRID_ATOM = 'runtime:light-grid';
export const LIGHT_GRID_KERNEL = 'native.logic-board.light-grid';
export const LIGHT_GRID_VERSION = 'playmind-light-grid-adapter-1';
export const LIGHT_GRID_ACTIONS = ['tap', 'pause', 'resume', 'restart'] as const;
export interface LightGridLayout { readonly profile: typeof LIGHT_GRID_PROFILE; readonly rows: readonly string[]; readonly moveBudget: number }
export interface LightGridRun { readonly layout: LightGridLayout; readonly rows: readonly string[]; readonly moves: number; readonly phase: 'playing' | 'paused' | 'won' | 'lost' }
export type LightGridAction = { kind: 'tap'; row: number; column: number } | { kind: 'pause' | 'resume' | 'restart' };
const fail = (): never => { throw new Error('PLAYMIND_LIGHT_GRID_INVALID'); };

/** GF(2) elimination produces a replayable solution, not a claim of minimum moves. */
export function solveLightGrid(rows: readonly string[]): readonly number[] {
  const height = rows.length, width = rows[0].length, n = height * width;
  const equations: bigint[] = [], pivots: number[] = [];
  for (let cell = 0; cell < n; cell++) {
    const row = Math.floor(cell / width), column = cell % width;
    let bits = rows[row][column] === '1' ? 1n << BigInt(n) : 0n;
    for (const [dr, dc] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const r = row + dr, c = column + dc;
      if (r >= 0 && r < height && c >= 0 && c < width) bits |= 1n << BigInt(r * width + c);
    }
    equations.push(bits);
  }
  let rank = 0;
  for (let column = 0; column < n; column++) {
    const bit = 1n << BigInt(column);
    let pivot = rank;
    while (pivot < n && (equations[pivot] & bit) === 0n) pivot++;
    if (pivot === n) continue;
    [equations[rank], equations[pivot]] = [equations[pivot], equations[rank]];
    for (let row = 0; row < n; row++) if (row !== rank && (equations[row] & bit) !== 0n) equations[row] ^= equations[rank];
    pivots.push(column); rank++;
  }
  const coefficients = (1n << BigInt(n)) - 1n, augmented = 1n << BigInt(n);
  for (const equation of equations) if ((equation & coefficients) === 0n && (equation & augmented) !== 0n) fail();
  return Object.freeze(pivots.filter((_, row) => (equations[row] & augmented) !== 0n));
}

export function parseLightGridLayout(value: unknown): LightGridLayout {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || input.profile !== LIGHT_GRID_PROFILE
      || !Number.isInteger(input.moveBudget) || (input.moveBudget as number) < 1 || (input.moveBudget as number) > 512
      || !Array.isArray(input.rows) || input.rows.length < 3 || input.rows.length > 6) return fail();
  const rows = input.rows;
  if (typeof rows[0] !== 'string' || rows[0].length < 3 || rows[0].length > 6
      || !rows.every(row => typeof row === 'string' && row.length === rows[0].length && /^[01]+$/.test(row))
      || !rows.some(row => row.includes('1'))) return fail();
  const solution = solveLightGrid(rows);
  // Conservative admission: the canonical solution must fit the declared budget.
  if (!solution.length || solution.length > (input.moveBudget as number)) return fail();
  return Object.freeze({ profile: LIGHT_GRID_PROFILE, rows: Object.freeze([...rows]), moveBudget: input.moveBudget as number });
}

export function createLightGridRun(value: unknown): LightGridRun {
  const layout = parseLightGridLayout(value);
  return Object.freeze({ layout, rows: layout.rows, moves: 0, phase: 'playing' });
}

function toggle(rows: readonly string[], row: number, column: number): readonly string[] {
  const board = rows.map(line => line.split(''));
  for (const [dr, dc] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const r = row + dr, c = column + dc;
    if (r >= 0 && r < board.length && c >= 0 && c < board[0].length) board[r][c] = board[r][c] === '0' ? '1' : '0';
  }
  return Object.freeze(board.map(line => line.join('')));
}

export function applyLightGridAction(run: LightGridRun, action: LightGridAction): LightGridRun {
  if (!action || !LIGHT_GRID_ACTIONS.includes(action.kind)) return fail();
  if (action.kind === 'restart') return createLightGridRun(run.layout);
  if (run.phase === 'won' || run.phase === 'lost') return run;
  if (action.kind === 'pause') return Object.freeze({ ...run, phase: 'paused' });
  if (action.kind === 'resume') return Object.freeze({ ...run, phase: 'playing' });
  if (action.kind !== 'tap' || !Number.isInteger(action.row) || !Number.isInteger(action.column)
      || action.row < 0 || action.row >= run.rows.length || action.column < 0 || action.column >= run.rows[0].length) return fail();
  if (run.phase !== 'playing') return run;
  const rows = toggle(run.rows, action.row, action.column), moves = run.moves + 1;
  const phase = rows.every(row => !row.includes('1')) ? 'won' : moves >= run.layout.moveBudget ? 'lost' : 'playing';
  return Object.freeze({ layout: run.layout, rows, moves, phase });
}

/** Procedural layout generation; no trained-model, semantic novelty, or device claim. */
export function generateLightGrid(seed: string, difficulty: 'introductory' | 'standard' | 'advanced'): LightGridLayout {
  if (typeof seed !== 'string' || !seed.trim() || seed.length > 128 || !['introductory', 'standard', 'advanced'].includes(difficulty)) return fail();
  const size = difficulty === 'introductory' ? 3 : difficulty === 'standard' ? 4 : 5;
  for (let attempt = 0; attempt < 16; attempt++) {
    const entropy = createHash('sha256').update(JSON.stringify([LIGHT_GRID_VERSION, seed, difficulty, attempt])).digest();
    let rows: readonly string[] = Array.from({ length: size }, () => '0'.repeat(size));
    for (let cell = 0; cell < size * size; cell++) if ((entropy[cell] & 3) === 0) rows = toggle(rows, Math.floor(cell / size), cell % size);
    if (!rows.some(row => row.includes('1'))) continue;
    const solution = solveLightGrid(rows);
    return parseLightGridLayout({ profile: LIGHT_GRID_PROFILE, rows,
      moveBudget: solution.length + (difficulty === 'introductory' ? 6 : difficulty === 'standard' ? 4 : 2) });
  }
  return fail();
}
