import { INTERACTION_GAMEPLAY_PROTOCOL, resolveInteractionKernels,
  type InteractionGenerationRequest, type InteractionCallerContext,
  type InteractionCapabilitySnapshot, type InteractionGameplayDefinition,
  type InteractionAction, type InteractionPhase, type InteractionPredicate,
  type InteractionKernelCapability } from '../interaction-gameplay-contract';
import { playMindDigest } from './integrity';
import { PlayMindRequestError, validPlayMindIdentity } from './request-parser';

type UiProfile = InteractionGameplayDefinition['ui']['profile'];
export interface PlayMindGameplayProfileContract {
  readonly kernelId: string;
  readonly version: string;
  readonly profileId: string;
  readonly uiProfiles: readonly UiProfile[];
  readonly requiredActionIds: readonly string[];
  readonly actions: readonly {
    id: string; input: InteractionAction['input']; coordinateSpace: InteractionAction['coordinateSpace'];
    slots: readonly string[]; labelKeys: readonly string[];
    enabledDuring: readonly InteractionPhase[]; completionEventIds: readonly string[];
    instructionKeys: readonly string[];
  }[];
}

/** Host-owned adapter/copy/asset/reward allowlists. Never accept this policy from
 * a player or a model. Empty/missing native profiles do not enable a fallback. */
export interface PlayMindGameplayCompilationPolicy {
  readonly id: string;
  readonly profiles: readonly PlayMindGameplayProfileContract[];
  readonly text: Readonly<Record<string, string>>;
  readonly assets: readonly { manifestId: string; assetId: string }[];
  readonly rewardPolicyIds: readonly string[];
  readonly bridges: readonly {
    fromKernelId: string; eventId: string; toKernelId: string;
    kernelActionId: string; maxTransfersPerRun: number;
  }[];
}

export interface CompiledPlayMindGameplay {
  readonly definition: InteractionGameplayDefinition;
  readonly definitionDigest: string;
  readonly runtimeVersion: string;
  readonly policyId: string;
  readonly copy: Readonly<Record<string, string>>;
}

const invalid = (code: string): never => { throw new PlayMindRequestError(code, 422); };
const reserved = new Set(['__proto__', 'prototype', 'constructor']);
function identity(value: unknown): string {
  if (!validPlayMindIdentity(value) || reserved.has(value)) return invalid('GAMEPLAY_ID_INVALID');
  return value;
}
function numeric(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1_000_000)
    return invalid('GAMEPLAY_NUMBER_INVALID');
  return value;
}
function integer(value: unknown, minimum: number, maximum: number): number {
  const n = numeric(value);
  if (!Number.isSafeInteger(n) || n < minimum || n > maximum) return invalid('GAMEPLAY_INTEGER_INVALID');
  return n;
}
function enumeration(value: unknown, values: readonly string[]): string {
  if (typeof value !== 'string' || !values.includes(value)) return invalid('GAMEPLAY_ENUM_INVALID');
  return value;
}
function record(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid('GAMEPLAY_OBJECT_REQUIRED');
  const result = value as Record<string, unknown>, keys = Object.keys(result);
  if (keys.length !== fields.length || keys.some(key => !fields.includes(key))) return invalid('GAMEPLAY_FIELDS_INVALID');
  return result;
}
function array(value: unknown, minimum: number, maximum: number): unknown[] {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) return invalid('GAMEPLAY_ARRAY_INVALID');
  return value;
}
function identifiers(value: unknown, minimum: number, maximum: number): string[] {
  const result = array(value, minimum, maximum).map(identity);
  if (new Set(result).size !== result.length) return invalid('GAMEPLAY_DUPLICATE_REFERENCE');
  return result;
}
function freezeTree<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

export function evaluatePlayMindPredicate(predicate: InteractionPredicate,
  variables: Readonly<Record<string, number>>): boolean {
  if (predicate.kind === 'compare') {
    const value = variables[predicate.variableId];
    if (!Number.isFinite(value)) return invalid('GAMEPLAY_OBSERVATION_MISSING');
    return predicate.operator === 'eq' ? value === predicate.value
      : predicate.operator === 'gte' ? value >= predicate.value : value <= predicate.value;
  }
  return predicate.kind === 'all'
    ? predicate.predicates.every(child => evaluatePlayMindPredicate(child, variables))
    : predicate.predicates.some(child => evaluatePlayMindPredicate(child, variables));
}

/** Pure bounded compilation. This neither authenticates a player nor creates a
 * native level, certifies solvability, executes Mix, publishes or mints rewards. */
export function compilePlayMindGameplayDefinition(text: string, context: {
  request: InteractionGenerationRequest; caller: InteractionCallerContext;
  snapshot: InteractionCapabilitySnapshot; policy: PlayMindGameplayCompilationPolicy;
  generatorVersion: string;
}): CompiledPlayMindGameplay {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 65_536)
    return invalid('GAMEPLAY_DEFINITION_TOO_LARGE');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return invalid('GAMEPLAY_DEFINITION_INVALID_JSON'); }
  const root = record(parsed, ['protocol', 'definitionId', 'revision', 'requestId', 'randomSeed',
    'capabilitySnapshotId', 'generatorVersion', 'kernels', 'actions', 'variables', 'rules',
    'levels', 'ui', 'assets', 'resourceBridges', 'settlement']);
  const { request, caller, snapshot, policy, generatorVersion } = context;
  const resolution = resolveInteractionKernels(request, caller, snapshot);
  if (!resolution.ok) return invalid(resolution.reason);
  identity(policy.id);
  if (root.protocol !== INTERACTION_GAMEPLAY_PROTOCOL || root.requestId !== request.requestId
      || root.randomSeed !== request.randomSeed || root.capabilitySnapshotId !== snapshot.id
      || root.generatorVersion !== generatorVersion) return invalid('GAMEPLAY_GENERATION_BINDING_MISMATCH');
  identity(root.definitionId); integer(root.revision, 1, 1_000_000); identity(root.generatorVersion);
  type Binding = { capability: InteractionKernelCapability; profile: PlayMindGameplayProfileContract };
  const bindings = new Map<string, Binding>();
  const kernels = array(root.kernels, resolution.kernels.length, resolution.kernels.length);
  kernels.forEach((value, index) => {
    const kernel = record(value, ['instanceId', 'atomId', 'kernelId', 'version', 'profileId']);
    const instanceId = identity(kernel.instanceId), capability = resolution.kernels[index];
    if (bindings.has(instanceId) || kernel.atomId !== capability.atomId
        || kernel.kernelId !== capability.kernelId || kernel.version !== capability.version
        || !capability.profileIds.includes(identity(kernel.profileId))) return invalid('GAMEPLAY_KERNEL_BINDING_INVALID');
    const matches = policy.profiles.filter(profile => profile.kernelId === capability.kernelId
      && profile.version === capability.version && profile.profileId === kernel.profileId);
    if (matches.length !== 1) return invalid('GAMEPLAY_NATIVE_PROFILE_UNAVAILABLE');
    bindings.set(instanceId, { capability, profile: matches[0] });
  });
  const actions = new Map<string, { value: Record<string, unknown>; binding: Binding;
    contract: PlayMindGameplayProfileContract['actions'][number] }>();
  const copy: Record<string, string> = Object.create(null);
  const copyKey = (value: unknown) => {
    const key = identity(value);
    if (!Object.prototype.hasOwnProperty.call(policy.text, key)
        || typeof policy.text[key] !== 'string' || !policy.text[key].trim()
        || policy.text[key].length > 320 || /[\u0000-\u0008\u000b-\u001f]/.test(policy.text[key]))
      return invalid('GAMEPLAY_COPY_KEY_UNAVAILABLE');
    copy[key] = policy.text[key];
    return key;
  };
  for (const value of array(root.actions, 1, 24)) {
    const action = record(value, ['id', 'kernelInstanceId', 'kernelActionId', 'input', 'labelKey',
      'enabledDuring', 'coordinateSpace']);
    const actionId = identity(action.id), binding = bindings.get(identity(action.kernelInstanceId));
    if (!binding || actions.has(actionId)) return invalid('GAMEPLAY_ACTION_BINDING_INVALID');
    const matches = binding.profile.actions.filter(item => item.id === action.kernelActionId);
    if (matches.length !== 1 || !binding.capability.actionIds.includes(identity(action.kernelActionId)))
      return invalid('GAMEPLAY_NATIVE_ACTION_UNAVAILABLE');
    const contract = matches[0];
    if (action.input !== contract.input || !binding.capability.inputs.includes(contract.input)
        || action.coordinateSpace !== contract.coordinateSpace
        || !contract.labelKeys.includes(copyKey(action.labelKey))) return invalid('GAMEPLAY_INPUT_UI_MISMATCH');
    const phases = identifiers(action.enabledDuring, 1, 6);
    if (phases.some(phase => !(contract.enabledDuring as readonly string[]).includes(phase)))
      return invalid('GAMEPLAY_ACTION_PHASE_INVALID');
    actions.set(actionId, { value: action, binding, contract });
  }
  for (const [instanceId, binding] of bindings) {
    if (binding.profile.requiredActionIds.some(actionId => ![...actions.values()].some(action =>
      action.value.kernelInstanceId === instanceId && action.value.kernelActionId === actionId)))
      return invalid('GAMEPLAY_REQUIRED_ACTION_MISSING');
  }
  const variables = new Map<string, { initial: number; minimum: number; maximum: number }>();
  for (const value of array(root.variables, 1, 32)) {
    const variable = record(value, ['id', 'initial', 'minimum', 'maximum']), variableId = identity(variable.id);
    const initial = numeric(variable.initial), minimum = numeric(variable.minimum), maximum = numeric(variable.maximum);
    if (variables.has(variableId) || minimum > maximum || initial < minimum || initial > maximum)
      return invalid('GAMEPLAY_VARIABLE_RANGE_INVALID');
    variables.set(variableId, { initial, minimum, maximum });
  }
  let predicateNodes = 0;
  const validatePredicate = (value: unknown, depth = 0): void => {
    if (depth > 8 || ++predicateNodes > 256) return invalid('GAMEPLAY_PREDICATE_BUDGET_EXCEEDED');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid('GAMEPLAY_PREDICATE_INVALID');
    const kind = (value as Record<string, unknown>).kind;
    if (kind === 'compare') {
      const node = record(value, ['kind', 'variableId', 'operator', 'value']);
      const variable = variables.get(identity(node.variableId));
      const threshold = numeric(node.value);
      enumeration(node.operator, ['eq', 'gte', 'lte']);
      if (!variable || threshold < variable.minimum || threshold > variable.maximum)
        return invalid('GAMEPLAY_PREDICATE_REFERENCE_INVALID');
    } else {
      const node = record(value, ['kind', 'predicates']);
      enumeration(node.kind, ['all', 'any']);
      for (const child of array(node.predicates, 1, 8)) validatePredicate(child, depth + 1);
    }
  };
  const ruleIds = new Set<string>();
  for (const value of array(root.rules, 0, 48)) {
    const rule = record(value, ['id', 'kernelInstanceId', 'eventId', 'when', 'effects']);
    const ruleId = identity(rule.id), binding = bindings.get(identity(rule.kernelInstanceId));
    if (ruleIds.has(ruleId) || !binding || !binding.capability.eventIds.includes(identity(rule.eventId)))
      return invalid('GAMEPLAY_RULE_EVENT_INVALID');
    ruleIds.add(ruleId); validatePredicate(rule.when);
    for (const effectValue of array(rule.effects, 1, 8)) {
      const effect = record(effectValue, ['variableId', 'operation', 'value']);
      const variable = variables.get(identity(effect.variableId));
      const amount = numeric(effect.value), operation = enumeration(effect.operation, ['set', 'add']);
      if (!variable || (operation === 'set' && (amount < variable.minimum || amount > variable.maximum)))
        return invalid('GAMEPLAY_EFFECT_INVALID');
    }
  }
  const levels = new Set<string>();
  const initial = Object.fromEntries([...variables].map(([key, variable]) => [key, variable.initial]));
  for (const value of array(root.levels, 1, 8)) {
    const level = record(value, ['id', 'layoutSeed', 'generatorProfileId', 'objective', 'failure',
      'simultaneousOutcome', 'restart', 'introducedActionIds']);
    const levelId = identity(level.id);
    if (levels.has(levelId) || ![...bindings.values()].some(binding =>
      binding.profile.profileId === level.generatorProfileId)) return invalid('GAMEPLAY_LEVEL_BINDING_INVALID');
    levels.add(levelId);
    if (typeof level.layoutSeed !== 'string' || !level.layoutSeed.trim() || level.layoutSeed.length > 128
        || /[\u0000-\u001f]/.test(level.layoutSeed)) return invalid('GAMEPLAY_LAYOUT_SEED_INVALID');
    validatePredicate(level.objective); validatePredicate(level.failure);
    enumeration(level.simultaneousOutcome, ['win', 'loss']); enumeration(level.restart, ['level', 'checkpoint']);
    if (identifiers(level.introducedActionIds, 1, 24).some(action => !actions.has(action)))
      return invalid('GAMEPLAY_TUTORIAL_ACTION_INVALID');
    if (evaluatePlayMindPredicate(level.objective as InteractionPredicate, initial)
        || evaluatePlayMindPredicate(level.failure as InteractionPredicate, initial))
      return invalid('GAMEPLAY_INITIAL_STATE_TERMINAL');
  }
  const ui = record(root.ui, ['profile', 'respectSystemInsets', 'pauseOnModal', 'actionBindings',
    'visibleVariables', 'objectiveLevelId', 'tutorial']);
  const uiProfile = enumeration(ui.profile, ['board', 'spatial-action', 'management', 'construction']);
  if (ui.respectSystemInsets !== true || ui.pauseOnModal !== true
      || !levels.has(identity(ui.objectiveLevelId)) || [...bindings.values()].some(binding =>
        !(binding.profile.uiProfiles as readonly string[]).includes(uiProfile))) return invalid('GAMEPLAY_UI_PROFILE_INVALID');
  const displayedActions = new Set<string>(), occupiedSlots = new Set<string>();
  for (const value of array(ui.actionBindings, actions.size, actions.size)) {
    const item = record(value, ['actionId', 'slot']);
    const actionId = identity(item.actionId), slot = identity(item.slot), action = actions.get(actionId);
    if (!action || displayedActions.has(actionId) || occupiedSlots.has(slot)
        || !action.contract.slots.includes(slot)) return invalid('GAMEPLAY_UI_SLOT_INVALID');
    displayedActions.add(actionId); occupiedSlots.add(slot);
  }
  if (identifiers(ui.visibleVariables, 1, 32).some(variable => !variables.has(variable)))
    return invalid('GAMEPLAY_HUD_VARIABLE_INVALID');
  const taughtActions = new Set<string>();
  for (const value of array(ui.tutorial, 1, 24)) {
    const step = record(value, ['actionId', 'completionEventId', 'instructionKey']);
    const actionId = identity(step.actionId), action = actions.get(actionId);
    if (!action || taughtActions.has(actionId)
        || !action.binding.capability.eventIds.includes(identity(step.completionEventId))
        || !action.contract.completionEventIds.includes(identity(step.completionEventId))
        || !action.contract.instructionKeys.includes(copyKey(step.instructionKey)))
      return invalid('GAMEPLAY_TUTORIAL_BINDING_INVALID');
    taughtActions.add(actionId);
  }
  for (const value of root.levels as Record<string, unknown>[]) {
    if ((value.introducedActionIds as string[]).some(action => !taughtActions.has(action)))
      return invalid('GAMEPLAY_INTRODUCTION_INCOMPLETE');
  }
  for (const value of array(root.assets, 0, 64)) {
    const asset = record(value, ['role', 'manifestId', 'assetId']);
    enumeration(asset.role, ['player', 'target', 'obstacle', 'terrain', 'prop']);
    const manifestId = identity(asset.manifestId), assetId = identity(asset.assetId);
    if (!policy.assets.some(item => item.manifestId === manifestId && item.assetId === assetId))
      return invalid('GAMEPLAY_ASSET_NOT_ADMITTED');
  }
  let transferBudget = 0;
  const bridgeIds = new Set<string>();
  for (const value of array(root.resourceBridges, 0, 8)) {
    const bridge = record(value, ['fromKernelInstanceId', 'eventId', 'toKernelInstanceId',
      'kernelActionId', 'maxTransfersPerRun']);
    const fromId = identity(bridge.fromKernelInstanceId), toId = identity(bridge.toKernelInstanceId);
    const from = bindings.get(fromId), to = bindings.get(toId);
    const eventId = identity(bridge.eventId), actionId = identity(bridge.kernelActionId);
    const transfers = integer(bridge.maxTransfersPerRun, 1, 64);
    const bridgeId = JSON.stringify([fromId, eventId, toId, actionId]);
    if (!from || !to || fromId === toId || bridgeIds.has(bridgeId)
        || !from.capability.eventIds.includes(eventId) || !to.capability.actionIds.includes(actionId)
        || !policy.bridges.some(item => item.fromKernelId === from.capability.kernelId
          && item.toKernelId === to.capability.kernelId && item.eventId === eventId
          && item.kernelActionId === actionId && transfers <= item.maxTransfersPerRun))
      return invalid('GAMEPLAY_RESOURCE_BRIDGE_NOT_ADMITTED');
    bridgeIds.add(bridgeId); transferBudget += transfers;
    if (transferBudget > 128) return invalid('GAMEPLAY_BRIDGE_BUDGET_EXCEEDED');
  }
  const settlement = record(root.settlement, ['authority', 'rewardPolicyId', 'continuation']);
  if (settlement.authority !== 'server' || !policy.rewardPolicyIds.includes(identity(settlement.rewardPolicyId)))
    return invalid('GAMEPLAY_REWARD_POLICY_NOT_ADMITTED');
  enumeration(settlement.continuation, ['pet-home', 'creator', 'community', 'replay']);
  const definition = freezeTree(parsed as InteractionGameplayDefinition);
  return freezeTree({ definition, definitionDigest: playMindDigest(definition),
    runtimeVersion: snapshot.runtimeVersion, policyId: policy.id, copy });
}
