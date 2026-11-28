import { createHash } from 'node:crypto';
import {
  SGMQ_GAMEPLAY_CORE_CATALOG, SGMQ_GAMEPLAY_FAMILIES,
  createFamilyPriorAtom, gameplayCoreById, gameplayFamilyById,
} from './catalog';
import { scoreGameplayMix, type SgmqMixTopology, type SgmqWorldRole } from './quantization';

const TOPOLOGIES: readonly SgmqMixTopology[] = [
  'layered', 'sequential', 'embedded', 'economic-coupling',
  'meta-progression', 'role-split', 'world-spatial',
];
const WORLD_ROLES: readonly SgmqWorldRole[] = [
  'portable-activity', 'venue-activity', 'personal-world',
  'persistent-business', 'big-world', 'learning-world',
];
const REFERENCE_BINDINGS: Readonly<Record<string, string>> = Object.freeze({
  'G02-02': 'runtime:warehouse-push',
  'G02-04': 'runtime:light-grid',
});
const SOURCE_ONLY_BINDINGS: Readonly<Record<string, string>> = Object.freeze({
  'G02-01': 'playmind-sliding-puzzle-layout-v1',
  'G02-03': 'playmind-mine-signal-layout-v1',
});

export interface PlayMindLibrarySelection {
  primaryCoreId: string;
  supportingCoreIds: string[];
  topology: SgmqMixTopology;
  worldRole: SgmqWorldRole;
  randomSeed: string;
  targetSessionSeconds: number;
}

function immutable<T>(input: T): Readonly<T> {
  const output = structuredClone(input);
  function freeze(value: unknown): void {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  }
  freeze(output);
  return output;
}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Strict planning input only. This is deliberately NOT a generation/admission request. */
export function parsePlayMindLibrarySelection(input: unknown): PlayMindLibrarySelection {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('LIBRARY_SELECTION_OBJECT_REQUIRED');
  }
  const data = input as Record<string, unknown>;
  const fields = ['primaryCoreId', 'supportingCoreIds', 'topology', 'worldRole', 'randomSeed', 'targetSessionSeconds'];
  if (Object.keys(data).length !== fields.length || Object.keys(data).some(key => !fields.includes(key))) {
    throw new Error('LIBRARY_SELECTION_FIELDS_INVALID');
  }
  if (typeof data.primaryCoreId !== 'string' || !gameplayCoreById(data.primaryCoreId)) {
    throw new Error('LIBRARY_PRIMARY_UNAVAILABLE');
  }
  if (!Array.isArray(data.supportingCoreIds) || data.supportingCoreIds.length > 2
      || data.supportingCoreIds.some(id => typeof id !== 'string' || !gameplayCoreById(id))) {
    throw new Error('LIBRARY_SUPPORTING_UNAVAILABLE');
  }
  const supportingCoreIds = data.supportingCoreIds as string[];
  if (new Set([data.primaryCoreId, ...supportingCoreIds]).size !== supportingCoreIds.length + 1) {
    throw new Error('LIBRARY_DUPLICATE_CORE');
  }
  if (!TOPOLOGIES.includes(data.topology as SgmqMixTopology)
      || !WORLD_ROLES.includes(data.worldRole as SgmqWorldRole)) {
    throw new Error('LIBRARY_TOPOLOGY_OR_WORLD_ROLE_INVALID');
  }
  if (typeof data.randomSeed !== 'string' || data.randomSeed.length < 1 || data.randomSeed.length > 128
      || /[\u0000-\u001f\u007f]/.test(data.randomSeed)) {
    throw new Error('LIBRARY_SEED_INVALID');
  }
  if (!Number.isInteger(data.targetSessionSeconds)
      || (data.targetSessionSeconds as number) < 15 || (data.targetSessionSeconds as number) > 300) {
    throw new Error('LIBRARY_SESSION_BUDGET_INVALID');
  }
  return {
    primaryCoreId: data.primaryCoreId, supportingCoreIds: [...supportingCoreIds],
    topology: data.topology as SgmqMixTopology, worldRole: data.worldRole as SgmqWorldRole,
    randomSeed: data.randomSeed, targetSessionSeconds: data.targetSessionSeconds as number,
  };
}

function describeCore(id: string) {
  const core = gameplayCoreById(id);
  if (!core) throw new Error('LIBRARY_CORE_UNAVAILABLE');
  const family = gameplayFamilyById(core.familyId);
  if (!family) throw new Error('LIBRARY_FAMILY_UNAVAILABLE');
  return {
    ...core, familyLabel: family.label,
    researchContract: family.contract,
    calibrationSource: 'family-prior' as const, confidence: 0.35,
    referenceRuntimeAtomId: REFERENCE_BINDINGS[id] ?? null,
    sourceOnlyProfile: SOURCE_ONLY_BINDINGS[id] ?? null,
    sourceOnlyProfileValidated: false,
    runtimeStatus: REFERENCE_BINDINGS[id] ? 'reference-binding-only' : 'unbound-in-candidate',
    appAdmission: 'not-evaluated' as const,
    nativeActionsUiAndOutcomesVerifiedHere: false,
  };
}

/** All existing catalogue entries, not a list of playable or generated games. */
export function listPlayMindLibrary() {
  return immutable({
    schema: 'playmind-existing-library-catalogue-v1',
    families: SGMQ_GAMEPLAY_FAMILIES.map(family => ({
      id: family.id, label: family.label,
      cores: SGMQ_GAMEPLAY_CORE_CATALOG.filter(core => core.familyId === family.id).map(core => describeCore(core.id)),
    })),
    familyCount: SGMQ_GAMEPLAY_FAMILIES.length,
    coreCount: SGMQ_GAMEPLAY_CORE_CATALOG.length,
    referenceBindingCount: Object.keys(REFERENCE_BINDINGS).length,
    scope: 'research-catalogue-and-planning',
    learnedModelUsed: false, executionAllowed: false, publication: 'blocked', rewardsGranted: false,
  });
}

function evaluatePair(primaryId: string, secondaryId: string, topology: SgmqMixTopology, worldRole: SgmqWorldRole) {
  const primary = createFamilyPriorAtom(primaryId);
  const secondary = createFamilyPriorAtom(secondaryId);
  const sharedForward = primary.produces.filter(resource => secondary.consumes.includes(resource));
  const sharedBackward = secondary.produces.filter(resource => primary.consumes.includes(resource));
  return {
    primaryCoreId: primaryId, secondaryCoreId: secondaryId,
    score: scoreGameplayMix({
      primary, secondary, topology, bridgeStrength: 0,
      worldFit: primary.contract.worldRoles.includes(worldRole) && secondary.contract.worldRoles.includes(worldRole) ? 100 : 0,
      executionEvidence: 0, nearestCatalogDistance: 0,
    }),
    resourceSuggestions: [
      ...sharedForward.map(resource => ({ fromCoreId: primaryId, toCoreId: secondaryId, output: resource, input: resource })),
      ...sharedBackward.map(resource => ({ fromCoreId: secondaryId, toCoreId: primaryId, output: resource, input: resource })),
    ],
    calibrationSource: 'family-prior', scoresArePredictions: true,
    learnedModelUsed: false, resourceBridgeExecuted: false,
  };
}

/** Reuses the original library and scoring algorithm. Never upgrades a prior to a native kernel. */
export function planPlayMindLibrarySelection(input: unknown) {
  const request = parsePlayMindLibrarySelection(input);
  const ids = [request.primaryCoreId, ...request.supportingCoreIds];
  const selected = ids.map(describeCore);
  const pairs = ids.flatMap((id, index) => ids.slice(index + 1).map(other =>
    evaluatePair(id, other, request.topology, request.worldRole)));
  const blockers = new Set<string>(['TRUSTED_GENERATION_HOST_AND_APP_ADMISSION_REQUIRED']);
  for (const core of selected) {
    if (!core.referenceRuntimeAtomId) blockers.add(`NATIVE_BINDING_REQUIRED:${core.id}`);
    if (!core.researchContract.worldRoles.includes(request.worldRole)) blockers.add(`WORLD_ROLE_OUTSIDE_FAMILY_PRIOR:${core.id}`);
  }
  if (pairs.length) blockers.add('MIX_EXECUTOR_NOT_CONNECTED');
  for (const pair of pairs) for (const gate of pair.score.hardGateFailures) blockers.add(`MIX_${gate.toUpperCase().replaceAll('-', '_')}`);
  const semanticFingerprint = digest({
    version: 'existing-library-v1', primary: request.primaryCoreId,
    supporting: [...request.supportingCoreIds].sort(), topology: request.topology,
  });
  const variations = [0.75, 1, 1.25].map((factor, index) => ({
    id: `extension-${index + 1}`,
    randomSeed: digest({ request, index }),
    targetSessionSeconds: Math.max(15, Math.min(300, Math.round(request.targetSessionSeconds * factor))),
    preservesPrimaryCoreId: request.primaryCoreId,
    status: 'design-variation', generatedLayout: false, changesGameplayMechanism: false,
  }));
  return immutable({
    schema: 'playmind-existing-library-plan-v1',
    mode: pairs.length ? 'extend-and-mix' : 'extend', request,
    selected, semanticFingerprint, semanticNovelty: 'not-evaluated',
    extension: { variations },
    mix: { topology: request.topology, pairs, runtimeCompositionImplemented: false },
    modelContext: {
      schema: 'playmind-existing-library-model-context-v1',
      selectedResearchCores: selected,
      selectedFamilyPriors: ids.map(createFamilyPriorAtom),
      suggestedPairs: pairs,
      trust: 'research-context-not-host-capabilities',
      requirements: [
        'Only use actions, event rules, assets, UI slots and outcome contracts from the trusted host profile.',
        'Catalogue IDs and family priors must not be used as proof of runtime implementation.',
        'Reject unsupported mechanisms or composition; never silently substitute warehouse or light-grid.',
        'Complete definitions still require the existing compiler and post-inference authorization.',
      ],
    },
    execution: { allowed: false, generationRequest: null, blockers: [...blockers] },
    modelInvoked: false, gameplayExecuted: false, publication: 'blocked', rewardsGranted: false,
  });
}

/** Design ranking over the existing library, not simulated games or learned preferences. */
export function rankPlayMindLibraryMixes(input: unknown, limit = 12) {
  const request = parsePlayMindLibrarySelection(input);
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) throw new Error('LIBRARY_RANK_LIMIT_INVALID');
  const excluded = new Set([request.primaryCoreId, ...request.supportingCoreIds]);
  const ranked = SGMQ_GAMEPLAY_CORE_CATALOG.filter(core => !excluded.has(core.id)).map(core => {
    const evaluation = evaluatePair(request.primaryCoreId, core.id, request.topology, request.worldRole);
    return { core: describeCore(core.id), evaluation };
  }).sort((left, right) =>
    left.evaluation.score.hardGateFailures.length - right.evaluation.score.hardGateFailures.length
    || right.evaluation.score.confidenceAdjustedScore - left.evaluation.score.confidenceAdjustedScore
    || left.core.id.localeCompare(right.core.id));
  return immutable({
    schema: 'playmind-existing-library-ranking-v1', primaryCoreId: request.primaryCoreId,
    candidateCount: ranked.length, proposals: ranked.slice(0, limit),
    learnedModelUsed: false, gameplayExecuted: false, executionAllowed: false,
    independentMechanismNoveltyMeasured: false, publication: 'blocked', rewardsGranted: false,
  });
}
