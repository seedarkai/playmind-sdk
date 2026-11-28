export const SGMQ_MODEL_ID = "seedark-gameplay-mix-quantization-18-v1" as const;
export const SGMQ_MODEL_VERSION = 1;

export const SGMQ_AXES = [
  "reflex",
  "precision",
  "timing",
  "motorLoad",
  "planning",
  "memory",
  "randomness",
  "hiddenInformation",
  "resourceEconomy",
  "stateComplexity",
  "ruleDensity",
  "emergence",
  "creativity",
  "socialDependency",
  "masteryDepth",
  "sessionContinuity",
  "worldPersistence",
  "emotionalIntensity",
] as const;

export type SgmqAxis = (typeof SGMQ_AXES)[number];
export type SgmqVector = Record<SgmqAxis, number>;

export type SgmqInputMode =
  | "tap"
  | "hold"
  | "swipe"
  | "drag"
  | "directional"
  | "aim"
  | "timing"
  | "text"
  | "voice"
  | "multi-touch";

export type SgmqSpatialMode =
  | "abstract"
  | "board"
  | "lane"
  | "plane-2d"
  | "room-3d"
  | "world-3d"
  | "first-person";

export type SgmqTemporalMode = "turn" | "real-time" | "hybrid" | "idle";

export type SgmqObjectiveMode =
  | "clear"
  | "reach"
  | "survive"
  | "defeat"
  | "collect"
  | "create"
  | "optimize"
  | "serve"
  | "express"
  | "socialize"
  | "learn";

export type SgmqProgressionMode =
  | "mastery"
  | "chapter"
  | "build"
  | "economy"
  | "collection"
  | "relationship"
  | "narrative"
  | "world";

export type SgmqSocialMode =
  | "solo"
  | "async"
  | "coop"
  | "pvp"
  | "asymmetric"
  | "shared-world"
  | "creator";

export type SgmqWorldRole =
  | "portable-activity"
  | "venue-activity"
  | "persistent-business"
  | "personal-world"
  | "big-world"
  | "learning-world";

export const SGMQ_MIX_TOPOLOGIES = [
  "layered",
  "sequential",
  "embedded",
  "economic-coupling",
  "meta-progression",
  "role-split",
  "world-spatial",
] as const;

export type SgmqMixTopology = (typeof SGMQ_MIX_TOPOLOGIES)[number];
export type SgmqCalibrationSource = "family-prior" | "designer" | "simulation" | "telemetry";

export interface SgmqStructuralContract {
  inputModes: readonly SgmqInputMode[];
  spatialModes: readonly SgmqSpatialMode[];
  temporalModes: readonly SgmqTemporalMode[];
  objectiveModes: readonly SgmqObjectiveMode[];
  progressionModes: readonly SgmqProgressionMode[];
  socialModes: readonly SgmqSocialMode[];
  worldRoles: readonly SgmqWorldRole[];
  runtimeCost: number;
}

export interface SgmqGameplayAtom {
  modelId: typeof SGMQ_MODEL_ID;
  id: string;
  familyId: string;
  label: string;
  vector: SgmqVector;
  contract: SgmqStructuralContract;
  produces: readonly string[];
  consumes: readonly string[];
  calibrationSource: SgmqCalibrationSource;
  confidence: number;
}

export interface SgmqMixInput {
  primary: SgmqGameplayAtom;
  secondary: SgmqGameplayAtom;
  topology: SgmqMixTopology;
  primaryWeight?: number;
  bridge?: SgmqResourceBridge;
  bridgeStrength: number;
  worldFit: number;
  nearestCatalogDistance?: number;
  executionEvidence?: number;
}

export interface SgmqResourceBridge {
  id: string;
  fromAtomId: string;
  output: string;
  toAtomId: string;
  input: string;
  transform: string;
}

export interface SgmqMixScore {
  modelId: typeof SGMQ_MODEL_ID;
  mixId: string;
  vector: SgmqVector;
  topology: SgmqMixTopology;
  compatibility: number;
  complementarity: number;
  novelty: number;
  clarity: number;
  retention: number;
  worldContinuity: number;
  feasibility: number;
  confidence: number;
  rawScore: number;
  confidenceAdjustedScore: number;
  publishClass: "candidate" | "experimental" | "reject";
  hardGateFailures: readonly string[];
}

const AXIS_WEIGHTS: SgmqVector = {
  reflex: 1,
  precision: 1,
  timing: 1,
  motorLoad: 0.8,
  planning: 1.1,
  memory: 0.8,
  randomness: 0.7,
  hiddenInformation: 0.8,
  resourceEconomy: 1.1,
  stateComplexity: 1,
  ruleDensity: 0.8,
  emergence: 1.2,
  creativity: 1,
  socialDependency: 1,
  masteryDepth: 1.1,
  sessionContinuity: 0.9,
  worldPersistence: 1.2,
  emotionalIntensity: 0.7,
};

const TOPOLOGY_CLARITY: Record<SgmqMixTopology, number> = {
  layered: 66,
  sequential: 90,
  embedded: 88,
  "economic-coupling": 84,
  "meta-progression": 86,
  "role-split": 76,
  "world-spatial": 92,
};

const TOPOLOGY_NOVELTY: Record<SgmqMixTopology, number> = {
  layered: 82,
  sequential: 52,
  embedded: 58,
  "economic-coupling": 78,
  "meta-progression": 65,
  "role-split": 88,
  "world-spatial": 62,
};

const FLEXIBLE_TOPOLOGIES = new Set<SgmqMixTopology>([
  "sequential",
  "embedded",
  "economic-coupling",
  "meta-progression",
  "world-spatial",
]);

function clamp(value: number, min = 0, max = 100) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function roundConfidence(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizedSetOverlap<T extends string>(left: readonly T[], right: readonly T[]) {
  const a = new Set(left);
  const b = new Set(right);
  const union = new Set([...a, ...b]);
  if (union.size === 0) return 100;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection += 1;
  return (intersection / union.size) * 100;
}

function hasResourceBridge(mix: SgmqMixInput) {
  if (!mix.bridge) return false;
  const atoms = new Map([
    [mix.primary.id, mix.primary],
    [mix.secondary.id, mix.secondary],
  ]);
  const source = atoms.get(mix.bridge.fromAtomId);
  const target = atoms.get(mix.bridge.toAtomId);
  if (!source || !target || source.id === target.id) return false;
  return source.produces.includes(mix.bridge.output)
    && target.consumes.includes(mix.bridge.input)
    && mix.bridge.transform.trim().length > 0;
}

export function quantizeVector(values: Partial<SgmqVector>, fallback = 0): SgmqVector {
  return Object.fromEntries(
    SGMQ_AXES.map((axis) => [axis, round(clamp(values[axis] ?? fallback))]),
  ) as SgmqVector;
}

export function createGameplayAtom(input: Omit<SgmqGameplayAtom, "modelId" | "vector"> & {
  vector: Partial<SgmqVector>;
}): SgmqGameplayAtom {
  return {
    ...input,
    modelId: SGMQ_MODEL_ID,
    vector: quantizeVector(input.vector),
    confidence: roundConfidence(clamp(input.confidence, 0, 1)),
    contract: {
      ...input.contract,
      runtimeCost: round(clamp(input.contract.runtimeCost)),
    },
  };
}

export function gameplayDistance(left: SgmqGameplayAtom | SgmqVector, right: SgmqGameplayAtom | SgmqVector) {
  const a = "vector" in left ? left.vector : left;
  const b = "vector" in right ? right.vector : right;
  let weightedDifference = 0;
  let totalWeight = 0;
  for (const axis of SGMQ_AXES) {
    const weight = AXIS_WEIGHTS[axis];
    weightedDifference += Math.abs(a[axis] - b[axis]) * weight;
    totalWeight += 100 * weight;
  }
  return round(clamp((weightedDifference / totalWeight) * 100));
}

export function mixGameplayVectors(
  primary: SgmqGameplayAtom,
  secondary: SgmqGameplayAtom,
  primaryWeight = 0.6,
) {
  const weight = clamp(primaryWeight, 0.5, 0.8);
  return quantizeVector(Object.fromEntries(
    SGMQ_AXES.map((axis) => [
      axis,
      primary.vector[axis] * weight + secondary.vector[axis] * (1 - weight),
    ]),
  ));
}

export function scoreGameplayMix(input: SgmqMixInput): SgmqMixScore {
  const primaryWeight = clamp((input.primaryWeight ?? 0.6) * 100, 50, 80) / 100;
  const bridgeStrength = clamp(input.bridgeStrength);
  const worldFit = clamp(input.worldFit);
  const executionEvidence = clamp(input.executionEvidence ?? 35);
  const distance = gameplayDistance(input.primary, input.secondary);
  const flexible = FLEXIBLE_TOPOLOGIES.has(input.topology);
  const inputOverlap = normalizedSetOverlap(
    input.primary.contract.inputModes,
    input.secondary.contract.inputModes,
  );
  const spatialOverlap = normalizedSetOverlap(
    input.primary.contract.spatialModes,
    input.secondary.contract.spatialModes,
  );
  const temporalOverlap = normalizedSetOverlap(
    input.primary.contract.temporalModes,
    input.secondary.contract.temporalModes,
  );
  const socialOverlap = normalizedSetOverlap(
    input.primary.contract.socialModes,
    input.secondary.contract.socialModes,
  );
  const resourceBridge = hasResourceBridge(input);
  const effectiveBridge = resourceBridge ? Math.max(bridgeStrength, 72) : bridgeStrength;

  const compatibility = clamp(
    (flexible ? 82 : inputOverlap) * 0.23
      + (flexible ? Math.max(68, temporalOverlap) : temporalOverlap) * 0.18
      + (flexible ? Math.max(62, spatialOverlap) : spatialOverlap) * 0.14
      + effectiveBridge * 0.23
      + socialOverlap * 0.08
      + worldFit * 0.14,
  );

  // The useful mix band is different enough to add behavior, but not so distant that it loses coherence.
  const complementarity = clamp(100 - Math.abs(distance - 38) * 2.15);
  const nearestDistance = clamp(input.nearestCatalogDistance ?? distance * 0.75);
  const novelty = clamp(nearestDistance * 0.65 + TOPOLOGY_NOVELTY[input.topology] * 0.35);
  const controlConflict = input.topology === "layered" ? Math.max(0, 70 - inputOverlap) * 0.35 : 0;
  const clarity = clamp(TOPOLOGY_CLARITY[input.topology] - controlConflict + effectiveBridge * 0.1);
  const progressionSignal = (
    input.primary.vector.masteryDepth
      + input.secondary.vector.masteryDepth
      + input.primary.vector.sessionContinuity
      + input.secondary.vector.sessionContinuity
  ) / 4;
  const retention = clamp(progressionSignal * 0.65 + complementarity * 0.2 + worldFit * 0.15);
  const persistenceSignal = (
    input.primary.vector.worldPersistence + input.secondary.vector.worldPersistence
  ) / 2;
  const worldContinuity = clamp(persistenceSignal * 0.55 + effectiveBridge * 0.25 + worldFit * 0.2);
  const runtimeCost = input.primary.contract.runtimeCost * primaryWeight
    + input.secondary.contract.runtimeCost * (1 - primaryWeight);
  const topologyCost = input.topology === "layered" ? 18 : input.topology === "role-split" ? 14 : 6;
  const feasibility = clamp((100 - runtimeCost - topologyCost) * 0.62 + executionEvidence * 0.38);
  const confidence = clamp(
    ((input.primary.confidence * primaryWeight)
      + (input.secondary.confidence * (1 - primaryWeight))) * 100 * 0.7
      + executionEvidence * 0.3,
  );

  const rawScore = clamp(
    compatibility * 0.2
      + complementarity * 0.16
      + novelty * 0.14
      + clarity * 0.14
      + retention * 0.12
      + worldContinuity * 0.14
      + feasibility * 0.1,
  );
  const confidenceAdjustedScore = clamp(rawScore * (0.7 + confidence * 0.003));
  const hardGateFailures: string[] = [];
  if (compatibility < 60) hardGateFailures.push("compatibility");
  if (clarity < 60) hardGateFailures.push("clarity");
  if (feasibility < 55) hardGateFailures.push("feasibility");
  if (input.topology === "economic-coupling" && !resourceBridge) {
    hardGateFailures.push("resource-bridge-contract");
  } else if (input.topology === "economic-coupling" && effectiveBridge < 65) {
    hardGateFailures.push("resource-bridge");
  }
  if (input.topology === "layered" && inputOverlap < 20) hardGateFailures.push("control-conflict");

  const publishClass = hardGateFailures.length > 0 || rawScore < 60 || confidenceAdjustedScore < 55
    ? "reject"
    : confidenceAdjustedScore >= 75 && confidence >= 55
      ? "candidate"
      : "experimental";

  return {
    modelId: SGMQ_MODEL_ID,
    mixId: `${input.primary.id}+${input.secondary.id}@${input.topology}`,
    vector: mixGameplayVectors(input.primary, input.secondary, primaryWeight),
    topology: input.topology,
    compatibility: round(compatibility),
    complementarity: round(complementarity),
    novelty: round(novelty),
    clarity: round(clarity),
    retention: round(retention),
    worldContinuity: round(worldContinuity),
    feasibility: round(feasibility),
    confidence: round(confidence),
    rawScore: round(rawScore),
    confidenceAdjustedScore: round(confidenceAdjustedScore),
    publishClass,
    hardGateFailures,
  };
}
