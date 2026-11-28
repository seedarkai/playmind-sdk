export type SeedarkPresentationProfile = "native" | "film_spatial" | "hybrid";
export type SeedarkPlanePoint = readonly [number, number];

export type SeedarkFilmAsset = {
  assetId: string;
  posterUrl: string;
  videoUrl?: string;
};

export type SeedarkFilmPresentation = {
  version: "seedark-presentation-v1";
  profile: "film_spatial" | "hybrid";
  view: {
    id: string;
    calibrationId: string;
    camera: "fixed";
    /** Ordered world corners: (0,0), (1,0), (1,1), (0,1), in media UV. */
    plane: readonly [SeedarkPlanePoint, SeedarkPlanePoint, SeedarkPlanePoint, SeedarkPlanePoint];
    verticalScale: number;
  };
  background: SeedarkFilmAsset & { loop?: boolean };
  /** Noninteractive shots freeze simulation, but never apply gameplay effects. */
  clips?: Array<{ eventId: string; asset: SeedarkFilmAsset & { videoUrl: string } }>;
  /** Authored transparent masks, ordered in normalized world Y, back to front. */
  occluders?: Array<{ assetId: string; imageUrl: string; depth: number }>;
};

export type SeedarkPresentationConfig =
  | { version: "seedark-presentation-v1"; profile: "native" }
  | SeedarkFilmPresentation;

export type SeedarkPresentationStatus = {
  requestedProfile: SeedarkPresentationProfile;
  actualProfile: SeedarkPresentationProfile;
  phase: "native" | "loading" | "ready" | "poster-only" | "event" | "fallback-native" | "destroyed";
  viewId?: string;
  calibrationId?: string;
  activeEventId?: string;
  issue?: string;
};

export type SeedarkPresentationRuntime = {
  readonly status: SeedarkPresentationStatus;
  triggerEvent: (eventId: string) => boolean;
  skipEvent: () => void;
  worldToScreen: (x: number, y: number) => { x: number; y: number } | null;
  screenToWorld: (x: number, y: number) => { x: number; y: number } | null;
};

export type SeedarkPresentationFrame = {
  frameId: number;
  simulationStep: number;
  simulationTime: number;
  paused: boolean;
  finished: boolean;
  blockedOnPresentation: boolean;
  presentation: SeedarkPresentationStatus;
  entityCount: number;
  entitiesTruncated: boolean;
  /** Metadata only: this is not a clean RGB capture or a verified run proof. */
  entities: ReadonlyArray<Readonly<{
    id: string; type: string; x: number; y: number; width: number; height: number;
  }>>;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function identifier(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(value);
}

function mediaPath(value: unknown): value is string {
  return typeof value === "string" && value.length <= 2048 && value.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u0020]/.test(value);
}

function filmAsset(value: unknown): boolean {
  const asset = record(value);
  return Boolean(asset && identifier(asset.assetId) && mediaPath(asset.posterUrl) && (asset.videoUrl === undefined || mediaPath(asset.videoUrl)));
}

export function isSeedarkPresentationConfig(value: unknown): value is SeedarkPresentationConfig {
  const config = record(value);
  if (!config || config.version !== "seedark-presentation-v1") return false;
  if (config.profile === "native") return true;
  if (config.profile !== "film_spatial" && config.profile !== "hybrid") return false;
  const view = record(config.view);
  if (!view || !identifier(view.id) || !identifier(view.calibrationId) || view.camera !== "fixed") return false;
  if (typeof view.verticalScale !== "number" || !Number.isFinite(view.verticalScale) || view.verticalScale <= 0 || view.verticalScale > 4) return false;
  const plane = view.plane;
  if (!Array.isArray(plane) || plane.length !== 4 || !plane.every(p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1))) return false;
  let direction = 0;
  let area = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = plane[i] as number[], b = plane[(i + 1) % 4] as number[], c = plane[(i + 2) % 4] as number[];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 0.0001 || (direction !== 0 && Math.sign(cross) !== direction)) return false;
    direction = Math.sign(cross);
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (Math.abs(area) < 0.01 || !filmAsset(config.background)) return false;
  const background = record(config.background);
  if (background?.loop !== undefined && typeof background.loop !== "boolean") return false;
  if (config.clips !== undefined) {
    if (!Array.isArray(config.clips) || config.clips.length > 12) return false;
    const events = new Set<string>();
    for (const item of config.clips) {
      const clip = record(item), asset = clip && record(clip.asset);
      if (!clip || !identifier(clip.eventId) || events.has(clip.eventId) || !filmAsset(asset) || !mediaPath(asset?.videoUrl)) return false;
      events.add(clip.eventId);
    }
  }
  if (config.occluders !== undefined) {
    if (!Array.isArray(config.occluders) || config.occluders.length > 8) return false;
    for (const item of config.occluders) {
      const mask = record(item);
      if (!mask || !identifier(mask.assetId) || !mediaPath(mask.imageUrl) || typeof mask.depth !== "number" || !Number.isFinite(mask.depth) || mask.depth < 0 || mask.depth > 1) return false;
    }
  }
  return true;
}

/** Projection changes presentation coordinates only, never scene/physics coordinates. */
export function createSeedarkGroundProjection(plane: SeedarkFilmPresentation["view"]["plane"]) {
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const rows: number[][] = [];
  corners.forEach(([x, y], i) => {
    const [u, v] = plane[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let column = 0; column < 8; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 8; row += 1) if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    if (Math.abs(divisor) < 1e-10) throw new Error("Seedark film ground plane is singular.");
    for (let j = column; j <= 8; j += 1) rows[column][j] /= divisor;
    for (let row = 0; row < 8; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let j = column; j <= 8; j += 1) rows[row][j] -= factor * rows[column][j];
    }
  }
  const m = [...rows.map(row => row[8]), 1];
  const [a, b, c, d, e, f, g, h, i] = m;
  const inverse = [e*i-f*h, c*h-b*i, b*f-c*e, f*g-d*i, a*i-c*g, c*d-a*f, d*h-e*g, b*g-a*h, a*e-b*d];
  const apply = (matrix: number[], x: number, y: number, lift = 0) => {
    const denominator = matrix[6] * x + matrix[7] * y + matrix[8];
    if (![x, y, lift, denominator].every(Number.isFinite) || Math.abs(denominator) < 1e-9) return null;
    return { x: (matrix[0]*x + matrix[1]*y + matrix[2]) / denominator, y: (matrix[3]*x + matrix[4]*y + matrix[5] - lift) / denominator };
  };
  return { project: (x: number, y: number, lift = 0) => apply(m, x, y, lift), unproject: (x: number, y: number) => apply(inverse, x, y) };
}
