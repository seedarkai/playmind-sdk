/** Explicit opt-in server/reference entry. Importing it starts nothing. */
export { createPlayMindReferenceApplication } from './reference-application';
export type { ReferenceApplicationOptions } from './reference-application';
export { createReferenceGenerationHttpHandler } from './reference-generation-http';
export type { ReferenceHttpOptions } from './reference-generation-http';
export {
  FOUR_REFERENCE_CORE_IDS, compileFourCoreReferenceDefinition, createFourCoreReferenceSession,
} from './four-core-reference';
export type { FourCoreId, FourCoreArtifact } from './four-core-reference';
export { createReferenceMixSession, REFERENCE_MIX_TOPOLOGIES } from './reference-mix-runtime';
export type { ReferenceMixTopology, ReferenceMixAdmission, ReferenceMixContext } from './reference-mix-runtime';
export { createReferenceMixGenerationService, createOllamaReferenceMixGenerationService } from './reference-mix-service';
export type { ReferenceMixAccess, ReferenceMixServiceOptions } from './reference-mix-service';
export { createOllamaReferenceGenerationService, createReferenceOllamaProvider } from './reference-ollama-provider';
export type { ReferenceOllamaOptions } from './reference-ollama-provider';
export { createReferenceGenerationService, ReferenceGenerationError } from './reference-generation-service';
export type {
  ReferenceGenerationOptions, ReferenceGenerationPrincipal, ReferenceSessionReply,
} from './reference-generation-service';
export {
  createPlayableReferenceSession, compilePlayableReferenceDefinition, PLAYABLE_REFERENCE_CORE_IDS,
} from './playable-reference-ports';
