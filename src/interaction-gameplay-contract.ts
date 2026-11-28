import type { SgmqMixTopology, SgmqWorldRole } from "./gameplay-quantization";

export const INTERACTION_GAMEPLAY_PROTOCOL = "seedark-interaction-gameplay-v1" as const;

export type InteractionSurface = "feed" | "personal-room" | "community-land";
export type InteractionPhase = "introduction" | "playing" | "paused" | "won" | "lost" | "settlement";
export type InteractionInput = "tap" | "drag" | "hold" | "directional" | "aim" | "select";

// seedId identifies the requesting character/agent. randomSeed is only procedural entropy.
// Account identity and ownership must come from authenticated application context.
export interface InteractionGenerationRequest {
  protocol: typeof INTERACTION_GAMEPLAY_PROTOCOL;
  requestId: string;
  randomSeed: string;
  surface: InteractionSurface;
  worldRole: SgmqWorldRole;
  intent: string;
  primaryAtomId: string;
  supportingAtomIds: readonly string[];
  topology: SgmqMixTopology;
  targetSessionSeconds: number;
  difficulty: "introductory" | "standard" | "advanced";
  recentSemanticFingerprints: readonly string[];
}

export interface InteractionCallerContext {
  accountId: string;
  seedId: string;
  capabilitySnapshotId: string;
  permittedSurfaces: readonly InteractionSurface[];
}

export interface InteractionKernelCapability {
  atomId: string;
  kernelId: string;
  version: string;
  // Produced by the host registry, never by a generation-model response.
  availability: "implemented" | "experimental" | "design-only";
  surfaces: readonly InteractionSurface[];
  inputs: readonly InteractionInput[];
  actionIds: readonly string[];
  eventIds: readonly string[];
  profileIds: readonly string[];
  compatibleKernelIds: readonly string[];
  topologies: readonly SgmqMixTopology[];
}

export interface InteractionCapabilitySnapshot {
  id: string;
  runtimeVersion: string;
  kernels: readonly InteractionKernelCapability[];
}

export interface InteractionKernelBinding {
  instanceId: string;
  atomId: string;
  kernelId: string;
  version: string;
  profileId: string;
}

export type InteractionPredicate =
  | { kind: "compare"; variableId: string; operator: "eq" | "gte" | "lte"; value: number }
  | { kind: "all" | "any"; predicates: readonly InteractionPredicate[] };

export interface InteractionAction {
  id: string;
  kernelInstanceId: string;
  kernelActionId: string;
  input: InteractionInput;
  labelKey: string;
  enabledDuring: readonly InteractionPhase[];
  // Touch coordinates must be transformed by the adapter, not relabelled in UI copy.
  coordinateSpace: "none" | "screen" | "board" | "world";
}

export interface InteractionGameplayDefinition {
  protocol: typeof INTERACTION_GAMEPLAY_PROTOCOL;
  definitionId: string;
  revision: number;
  requestId: string;
  randomSeed: string;
  capabilitySnapshotId: string;
  generatorVersion: string;
  kernels: readonly InteractionKernelBinding[];
  actions: readonly InteractionAction[];
  variables: readonly { id: string; initial: number; minimum: number; maximum: number }[];
  rules: readonly {
    id: string;
    kernelInstanceId: string;
    eventId: string;
    when: InteractionPredicate;
    effects: readonly { variableId: string; operation: "set" | "add"; value: number }[];
  }[];
  levels: readonly {
    id: string;
    layoutSeed: string;
    generatorProfileId: string;
    objective: InteractionPredicate;
    failure: InteractionPredicate;
    simultaneousOutcome: "win" | "loss";
    restart: "level" | "checkpoint";
    introducedActionIds: readonly string[];
  }[];
  ui: {
    profile: "board" | "spatial-action" | "management" | "construction";
    respectSystemInsets: true;
    pauseOnModal: true;
    actionBindings: readonly { actionId: string; slot: string }[];
    visibleVariables: readonly string[];
    // The same objective and failure predicates drive HUD and settlement.
    objectiveLevelId: string;
    tutorial: readonly { actionId: string; completionEventId: string; instructionKey: string }[];
  };
  assets: readonly {
    role: "player" | "target" | "obstacle" | "terrain" | "prop";
    manifestId: string;
    assetId: string;
  }[];
  resourceBridges: readonly {
    fromKernelInstanceId: string;
    eventId: string;
    toKernelInstanceId: string;
    kernelActionId: string;
    maxTransfersPerRun: number;
  }[];
  settlement: {
    authority: "server";
    // Names a server-owned policy, not an amount the client can mint.
    rewardPolicyId: string;
    continuation: "pet-home" | "creator" | "community" | "replay";
  };
}

export type InteractionEvidenceCheck =
  | "schema"
  | "kernel-binding"
  | "solvability"
  | "input-ui-consistency"
  | "semantic-duplicate"
  | "performance"
  | "asset-availability"
  | "settlement-authority"
  | "device-playthrough";

export interface InteractionEvaluationRecord {
  // Evidence is created by evaluators and bound to exact content, not self-reported by a model.
  definitionDigest: string;
  runtimeVersion: string;
  capabilitySnapshotId: string;
  check: InteractionEvidenceCheck;
  outcome: "passed" | "failed" | "not-evaluated";
  evidenceId?: string;
}

export interface InteractionCandidate {
  status: "candidate";
  definition: InteractionGameplayDefinition;
  evidence: readonly InteractionEvaluationRecord[];
}

export type InteractionKernelResolution =
  | { ok: true; kernels: readonly InteractionKernelCapability[]; next: "generate-candidate" }
  | { ok: false; reason: string; unsupportedAtomIds: readonly string[] };

/**
 * Planning gate only, not authentication, JSON validation, playability certification,
 * or a publisher. The host must supply the trusted caller and runtime snapshot.
 * No unsupported atom is silently mapped to a runner, collector, or timing fallback.
 */
export function resolveInteractionKernels(
  request: InteractionGenerationRequest,
  caller: InteractionCallerContext,
  snapshot: InteractionCapabilitySnapshot,
): InteractionKernelResolution {
  const reject = (reason: string, unsupportedAtomIds: readonly string[] = []): InteractionKernelResolution =>
    ({ ok: false, reason, unsupportedAtomIds });

  if (request.protocol !== INTERACTION_GAMEPLAY_PROTOCOL) return reject("PROTOCOL_UNSUPPORTED");
  if (!caller.accountId || !caller.seedId) return reject("CALLER_CONTEXT_REQUIRED");
  if (caller.capabilitySnapshotId !== snapshot.id) return reject("CAPABILITY_SNAPSHOT_MISMATCH");
  if (!caller.permittedSurfaces.includes(request.surface)) return reject("SURFACE_NOT_PERMITTED");
  if (!request.requestId || !request.randomSeed || !request.primaryAtomId) return reject("REQUEST_IDENTITY_REQUIRED");
  if (!Number.isFinite(request.targetSessionSeconds) || request.targetSessionSeconds <= 0) return reject("SESSION_BUDGET_INVALID");

  const atomIds = [request.primaryAtomId, ...request.supportingAtomIds];
  if (atomIds.length > 3 || new Set(atomIds).size !== atomIds.length) return reject("INVALID_KERNEL_COMPOSITION");

  const selected: InteractionKernelCapability[] = [];
  const unsupported: string[] = [];
  for (const atomId of atomIds) {
    const matches = snapshot.kernels.filter(kernel => kernel.atomId === atomId);
    // One selected implementation per atom per snapshot avoids order-dependent routing.
    if (matches.length !== 1) {
      unsupported.push(atomId);
      continue;
    }
    const kernel = matches[0];
    if (kernel.availability !== "implemented" || !kernel.surfaces.includes(request.surface)) {
      unsupported.push(atomId);
      continue;
    }
    selected.push(kernel);
  }
  if (unsupported.length) return reject("RUNTIME_CAPABILITY_UNAVAILABLE", unsupported);
  if (selected.length > 1) {
    for (const kernel of selected) {
      if (!kernel.topologies.includes(request.topology)) return reject("TOPOLOGY_UNSUPPORTED");
      for (const other of selected) {
        if (other !== kernel && !kernel.compatibleKernelIds.includes(other.kernelId)) return reject("KERNEL_COMPOSITION_UNSUPPORTED");
      }
    }
  }
  return { ok: true, kernels: selected, next: "generate-candidate" };
}
