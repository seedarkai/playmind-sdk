/** Reference executor. Not an Android adapter or an authoritative reward service. */
export const WAREHOUSE_PROFILE = "playmind-warehouse-layout-v1" as const;
export const WAREHOUSE_ACTIONS = ["up", "down", "left", "right", "undo", "restart", "pause", "resume"] as const;
export type WarehouseAction = (typeof WAREHOUSE_ACTIONS)[number];
export type WarehouseDirection = "up" | "down" | "left" | "right";
export type WarehousePhase = "playing" | "paused" | "won" | "lost";

export interface WarehouseLayout {
  profile: typeof WAREHOUSE_PROFILE;
  // # wall, space floor, . goal, $ crate, @ player, * docked crate, + player on goal.
  rows: readonly string[];
  moveBudget: number;
}

export interface WarehousePosition {
  player: number;
  crates: readonly number[];
  moves: number;
  pushes: number;
}

export interface WarehouseRun {
  layout: WarehouseLayout;
  width: number;
  height: number;
  walls: readonly number[];
  goals: readonly number[];
  position: WarehousePosition;
  phase: WarehousePhase;
  history: readonly WarehousePosition[];
}

export interface WarehouseTransition {
  run: WarehouseRun;
  event: "moved" | "pushed" | "blocked" | "undone" | "restarted" | "paused" | "resumed" | "ignored" | "won" | "lost";
}

export const DIRECTION_DELTAS: Readonly<Record<WarehouseDirection, readonly [number, number]>> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

export function createWarehouseRun(input: WarehouseLayout): WarehouseRun {
  if (!input || input.profile !== WAREHOUSE_PROFILE || !Array.isArray(input.rows)) throw new Error("WAREHOUSE_LAYOUT_INVALID");
  const height = input.rows.length;
  const width = typeof input.rows[0] === "string" ? input.rows[0].length : 0;
  if (height < 5 || height > 9 || width < 5 || width > 9 ||
      !Number.isSafeInteger(input.moveBudget) || input.moveBudget < 1 || input.moveBudget > 512) throw new Error("WAREHOUSE_BUDGET_INVALID");
  const walls: number[] = [], goals: number[] = [], crates: number[] = [], players: number[] = [];
  input.rows.forEach((row, y) => {
    if (typeof row !== "string" || row.length !== width || /[^# .$@*+]/.test(row)) throw new Error("WAREHOUSE_ROW_INVALID");
    Array.from(row).forEach((cell, x) => {
      if ((y === 0 || x === 0 || y === height - 1 || x === width - 1) && cell !== "#") throw new Error("WAREHOUSE_BORDER_OPEN");
      const id = y * width + x;
      if (cell === "#") walls.push(id);
      if (".*+".includes(cell)) goals.push(id);
      if ("$*".includes(cell)) crates.push(id);
      if ("@+".includes(cell)) players.push(id);
    });
  });
  if (players.length !== 1 || crates.length < 1 || crates.length > 3 || goals.length !== crates.length) throw new Error("WAREHOUSE_ENTITY_COUNTS_INVALID");
  if (crates.every(cell => goals.includes(cell))) throw new Error("WAREHOUSE_ALREADY_SOLVED");
  const layout = Object.freeze({ profile: WAREHOUSE_PROFILE, rows: Object.freeze([...input.rows]), moveBudget: input.moveBudget });
  return Object.freeze({
    layout, width, height, walls: Object.freeze(walls), goals: Object.freeze(goals),
    position: Object.freeze({ player: players[0], crates: Object.freeze(crates), moves: 0, pushes: 0 }),
    phase: "playing", history: Object.freeze([]),
  });
}

export function warehouseNeighbor(cell: number, direction: WarehouseDirection, width: number, height: number): number | null {
  const [dx, dy] = DIRECTION_DELTAS[direction];
  const x = cell % width + dx, y = Math.floor(cell / width) + dy;
  return x < 0 || x >= width || y < 0 || y >= height ? null : y * width + x;
}

export function applyWarehouseAction(run: WarehouseRun, action: WarehouseAction): WarehouseTransition {
  const unchanged = (event: WarehouseTransition["event"]): WarehouseTransition => ({ run, event });
  if (action === "restart") return { run: createWarehouseRun(run.layout), event: "restarted" };
  if (action === "pause" && run.phase === "playing") return { run: Object.freeze({ ...run, phase: "paused" }), event: "paused" };
  if (action === "resume" && run.phase === "paused") return { run: Object.freeze({ ...run, phase: "playing" }), event: "resumed" };
  if (run.phase !== "playing") return unchanged("ignored");
  if (action === "undo") {
    if (!run.history.length) return unchanged("ignored");
    return { run: Object.freeze({ ...run, position: run.history[run.history.length - 1], history: Object.freeze(run.history.slice(0, -1)) }), event: "undone" };
  }
  if (action !== "up" && action !== "down" && action !== "left" && action !== "right") return unchanged("ignored");
  const next = warehouseNeighbor(run.position.player, action, run.width, run.height);
  if (next === null || run.walls.includes(next)) return unchanged("blocked");
  const index = run.position.crates.indexOf(next);
  const crates = [...run.position.crates];
  if (index >= 0) {
    const beyond = warehouseNeighbor(next, action, run.width, run.height);
    if (beyond === null || run.walls.includes(beyond) || crates.includes(beyond)) return unchanged("blocked");
    crates[index] = beyond;
    crates.sort((a, b) => a - b);
  }
  const position = Object.freeze({ player: next, crates: Object.freeze(crates), moves: run.position.moves + 1, pushes: run.position.pushes + (index >= 0 ? 1 : 0) });
  // The final allowed move may win. Winning takes precedence over exhausted moves.
  const phase: WarehousePhase = crates.every(cell => run.goals.includes(cell)) ? "won" : position.moves >= run.layout.moveBudget ? "lost" : "playing";
  const updated = Object.freeze({ ...run, position, phase, history: Object.freeze([...run.history.slice(-47), run.position]) });
  return { run: updated, event: phase === "won" ? "won" : phase === "lost" ? "lost" : index >= 0 ? "pushed" : "moved" };
}

/** HUD, introduction and terminal copy derive from the same layout and run. */
export function describeWarehouseRun(run: WarehouseRun) {
  const docked = run.position.crates.filter(cell => run.goals.includes(cell)).length;
  const actions: WarehouseAction[] = run.phase === "playing"
    ? ["up", "down", "left", "right", ...(run.history.length ? ["undo" as const] : []), "pause", "restart"]
    : run.phase === "paused" ? ["resume", "restart"] : ["restart"];
  return {
    profile: "board" as const, phase: run.phase, respectSystemInsets: true, pauseOnModal: true,
    actions, docked, target: run.goals.length, moves: run.position.moves,
    remainingMoves: Math.max(0, run.layout.moveBudget - run.position.moves),
    instructions: "Use the four directions to walk and push one crate at a time. Crates cannot be pulled. Blocked input costs no moves. Undo restores the last legal move while playing.",
    objective: `Place all ${run.goals.length} crates on goals within ${run.layout.moveBudget} legal moves.`,
    failure: "The move budget runs out before every crate is on a goal. If stuck, undo while playing or restart.",
    outcome: run.phase === "won" ? "All crates are on goals." : run.phase === "lost" ? "Move budget exhausted. Restart to try again." : null,
    coordinateSpace: "board" as const, upRowDelta: -1, downRowDelta: 1,
    rewardAuthority: "server" as const, rewardsGranted: false,
  };
}
