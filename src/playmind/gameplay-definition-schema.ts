export const PLAYMIND_GAMEPLAY_GENERATION_PATH = '/api/seedark/playmind/lab/gameplay-definitions';
export const PLAYMIND_GAMEPLAY_GENERATOR_PROTOCOL = 'playmind-full-gameplay-generation-v1';

const id = { type: 'string', minLength: 1, maxLength: 128 };
const number = { type: 'number', minimum: -1_000_000, maximum: 1_000_000 };
const choices = (...values: string[]) => ({ type: 'string', enum: values });
const list = (items: unknown, maximum: number, minimum = 0) =>
  ({ type: 'array', items, minItems: minimum, maxItems: maximum });
const object = (properties: Record<string, unknown>) =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const predicate = { $ref: '#/$defs/predicate' };
const phase = choices('introduction', 'playing', 'paused', 'won', 'lost', 'settlement');

/** Output grammar, not an authorization or playability certificate. The compiler
 * separately checks host-owned native profiles, references and numeric bounds. */
export const PLAYMIND_GAMEPLAY_DEFINITION_SCHEMA = {
  ...object({
    protocol: { const: 'seedark-interaction-gameplay-v1' },
    definitionId: id, revision: { type: 'integer', minimum: 1, maximum: 1_000_000 },
    requestId: id, randomSeed: id, capabilitySnapshotId: id, generatorVersion: id,
    kernels: list(object({ instanceId: id, atomId: id, kernelId: id, version: id, profileId: id }), 3, 1),
    actions: list(object({
      id, kernelInstanceId: id, kernelActionId: id,
      input: choices('tap', 'drag', 'hold', 'directional', 'aim', 'select'),
      labelKey: id, enabledDuring: list(phase, 6, 1),
      coordinateSpace: choices('none', 'screen', 'board', 'world'),
    }), 24, 1),
    variables: list(object({ id, initial: number, minimum: number, maximum: number }), 32, 1),
    rules: list(object({ id, kernelInstanceId: id, eventId: id, when: predicate,
      effects: list(object({ variableId: id, operation: choices('set', 'add'), value: number }), 8, 1),
    }), 48),
    levels: list(object({ id, layoutSeed: id, generatorProfileId: id,
      objective: predicate, failure: predicate, simultaneousOutcome: choices('win', 'loss'),
      restart: choices('level', 'checkpoint'), introducedActionIds: list(id, 24, 1),
    }), 8, 1),
    ui: object({ profile: choices('board', 'spatial-action', 'management', 'construction'),
      respectSystemInsets: { const: true }, pauseOnModal: { const: true },
      actionBindings: list(object({ actionId: id, slot: id }), 24, 1),
      visibleVariables: list(id, 32, 1), objectiveLevelId: id,
      tutorial: list(object({ actionId: id, completionEventId: id, instructionKey: id }), 24, 1),
    }),
    assets: list(object({ role: choices('player', 'target', 'obstacle', 'terrain', 'prop'),
      manifestId: id, assetId: id }), 64),
    resourceBridges: list(object({ fromKernelInstanceId: id, eventId: id,
      toKernelInstanceId: id, kernelActionId: id,
      maxTransfersPerRun: { type: 'integer', minimum: 1, maximum: 64 },
    }), 8),
    settlement: object({ authority: { const: 'server' }, rewardPolicyId: id,
      continuation: choices('pet-home', 'creator', 'community', 'replay') }),
  }),
  $defs: { predicate: { oneOf: [
    object({ kind: { const: 'compare' }, variableId: id,
      operator: choices('eq', 'gte', 'lte'), value: number }),
    object({ kind: choices('all', 'any'), predicates: list(predicate, 8, 1) }),
  ] } },
};
