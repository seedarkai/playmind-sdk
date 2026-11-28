import type { InteractionGenerationRequest, InteractionCapabilitySnapshot } from '../interaction-gameplay-contract';
import type { PlayMindGameplayCompilationPolicy } from './gameplay-definition-compiler';
import type { PLAYMIND_GAMEPLAY_DEFINITION_SCHEMA, PLAYMIND_GAMEPLAY_GENERATOR_PROTOCOL } from './gameplay-definition-schema';

export interface PlayMindGameplayModelInput {
  readonly protocol: typeof PLAYMIND_GAMEPLAY_GENERATOR_PROTOCOL;
  readonly request: InteractionGenerationRequest;
  readonly snapshot: InteractionCapabilitySnapshot;
  readonly policy: PlayMindGameplayCompilationPolicy;
  readonly generatorVersion: string;
  readonly outputSchema: typeof PLAYMIND_GAMEPLAY_DEFINITION_SCHEMA;
  readonly nativeContext?: Readonly<Record<string, unknown>>;
}
/** Type boundary only. This candidate does not ship the private authenticated service. */
export interface PlayMindGameplayGenerationDependencies<Credential> {
  readonly generateDefinition: (input: PlayMindGameplayModelInput, signal: AbortSignal) => Promise<string>;
}
