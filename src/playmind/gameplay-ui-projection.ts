import type { InteractionPhase } from '../interaction-gameplay-contract';
import { evaluatePlayMindPredicate, type CompiledPlayMindGameplay } from './gameplay-definition-compiler';
import { PlayMindRequestError } from './request-parser';

function observedVariables(compiled: CompiledPlayMindGameplay, observed: Readonly<Record<string, number>>) {
  if (!observed || typeof observed !== 'object' || Array.isArray(observed)
      || Object.keys(observed).length !== compiled.definition.variables.length)
    throw new PlayMindRequestError('GAMEPLAY_OBSERVATION_INVALID', 422);
  const result: Record<string, number> = Object.create(null);
  for (const variable of compiled.definition.variables) {
    const value = observed[variable.id];
    if (!Object.prototype.hasOwnProperty.call(observed, variable.id)
        || !Number.isFinite(value) || value < variable.minimum || value > variable.maximum)
      throw new PlayMindRequestError('GAMEPLAY_OBSERVATION_INVALID', 422);
    result[variable.id] = value;
  }
  return Object.freeze(result);
}

export function initialPlayMindGameplayVariables(compiled: CompiledPlayMindGameplay) {
  return observedVariables(compiled, Object.fromEntries(
    compiled.definition.variables.map(variable => [variable.id, variable.initial])));
}

/** One bounded rule tick from a host-confirmed native event. This never moves a
 * native object, performs a resource bridge or grants a reward. Event authenticity,
 * deduplication and ordered delivery belong to the owned native session host. */
export function applyPlayMindGameplayEvent(compiled: CompiledPlayMindGameplay,
  observed: Readonly<Record<string, number>>, kernelInstanceId: string, eventId: string) {
  const before = observedVariables(compiled, observed);
  if (!compiled.definition.kernels.some(kernel => kernel.instanceId === kernelInstanceId))
    throw new PlayMindRequestError('GAMEPLAY_EVENT_INSTANCE_INVALID', 422);
  const matching = compiled.definition.rules.filter(rule => rule.kernelInstanceId === kernelInstanceId
    && rule.eventId === eventId && evaluatePlayMindPredicate(rule.when, before));
  const next = { ...before };
  for (const rule of matching) {
    for (const effect of rule.effects) {
      const value = effect.operation === 'set' ? effect.value : next[effect.variableId] + effect.value;
      next[effect.variableId] = value;
    }
  }
  // Fail atomically on overflow/out-of-range effects, rather than silently clamp.
  return observedVariables(compiled, next);
}

/** Declarative native-control projection, not an Android widget renderer. The
 * HUD, instructions and terminal predicate descriptions share the same definition. */
export function projectPlayMindGameplayUi(compiled: CompiledPlayMindGameplay,
  observed: Readonly<Record<string, number>>, phase: InteractionPhase,
  levelId = compiled.definition.ui.objectiveLevelId) {
  if (!['introduction', 'playing', 'paused', 'won', 'lost', 'settlement'].includes(phase))
    throw new PlayMindRequestError('GAMEPLAY_PHASE_INVALID', 422);
  const variables = observedVariables(compiled, observed), definition = compiled.definition;
  const level = definition.levels.find(item => item.id === levelId);
  if (!level) throw new PlayMindRequestError('GAMEPLAY_LEVEL_UNAVAILABLE', 422);
  const victory = evaluatePlayMindPredicate(level.objective, variables);
  const failure = evaluatePlayMindPredicate(level.failure, variables);
  const outcome = victory && failure ? (level.simultaneousOutcome === 'win' ? 'won' : 'lost')
    : victory ? 'won' : failure ? 'lost' : null;
  if ((phase === 'won' || phase === 'lost') && phase !== outcome)
    throw new PlayMindRequestError('GAMEPLAY_TERMINAL_STATE_MISMATCH', 422);
  if (phase === 'settlement' && !outcome)
    throw new PlayMindRequestError('GAMEPLAY_SETTLEMENT_WITHOUT_OUTCOME', 422);
  const effectivePhase: InteractionPhase = phase === 'settlement' ? phase : outcome ?? phase;
  const actions = definition.ui.actionBindings.map(binding => {
    const action = definition.actions.find(item => item.id === binding.actionId)!;
    return { id: action.id, slot: binding.slot, label: compiled.copy[action.labelKey],
      input: action.input, coordinateSpace: action.coordinateSpace,
      kernelInstanceId: action.kernelInstanceId, kernelActionId: action.kernelActionId,
      enabled: action.enabledDuring.includes(effectivePhase), minimumTouchTargetDp: 48 };
  });
  return {
    schema: 'playmind-gameplay-ui-projection-v1', definitionDigest: compiled.definitionDigest,
    runtimeVersion: compiled.runtimeVersion, profile: definition.ui.profile,
    phase: effectivePhase, levelId, respectSystemInsets: true, pauseOnModal: true,
    actions, hud: definition.ui.visibleVariables.map(id => ({ id, value: variables[id] })),
    introduction: definition.ui.tutorial.filter(step => level.introducedActionIds.includes(step.actionId))
      .map(step => ({ actionId: step.actionId, instruction: compiled.copy[step.instructionKey],
        completionEventId: step.completionEventId })),
    objective: level.objective, failure: level.failure,
    simultaneousOutcome: level.simultaneousOutcome, restart: level.restart, outcome,
    settlement: { authority: 'server', status: 'not-connected', rewardsGranted: false,
      rewardPolicyId: definition.settlement.rewardPolicyId, continuation: definition.settlement.continuation },
  };
}
