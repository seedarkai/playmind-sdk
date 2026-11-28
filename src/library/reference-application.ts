/** Complete opt-in reference assembly; returns a handler, never starts a listener. */
import { createReferenceGenerationService } from './reference-generation-service';
import { ReferenceMixServiceOptions, createReferenceMixGenerationService } from './reference-mix-service';
import { ReferenceOllamaOptions, createReferenceOllamaProvider } from './reference-ollama-provider';
import { ReferenceHttpOptions, createReferenceGenerationHttpHandler } from './reference-generation-http';

export type ReferenceApplicationOptions = ReferenceOllamaOptions
  & Pick<ReferenceMixServiceOptions, 'crypto' | 'authorize' | 'admitMixAccess'>
  & Pick<ReferenceHttpOptions, 'endpoint' | 'allowLoopbackHttpForDevelopment' | 'admitRequest' | 'resolveActor'>;

export function createPlayMindReferenceApplication(options: ReferenceApplicationOptions) {
  // Share one provider across single/Mix services so they share its inference
  // busy guard. This is not a scheduler for other processes or production jobs.
  const provider = createReferenceOllamaProvider(options);
  const single = createReferenceGenerationService({ ...provider, crypto: options.crypto, authorize: options.authorize });
  let mix: ReturnType<typeof createReferenceMixGenerationService> | undefined;
  try {
    const mixed = createReferenceMixGenerationService({
      ...provider, crypto: options.crypto, authorize: options.authorize, admitMixAccess: options.admitMixAccess,
    });
    mix = mixed;
    const handle = createReferenceGenerationHttpHandler({
      single, mix: mixed, endpoint: options.endpoint,
      allowLoopbackHttpForDevelopment: options.allowLoopbackHttpForDevelopment,
      admitRequest: options.admitRequest, resolveActor: options.resolveActor,
    });
    return {
      handle, single, mix: mixed,
      execution: 'isolated-reference-only' as const,
      productionMounted: false as const,
      dispose() { single.dispose(); mixed.dispose(); },
    };
  } catch (error) { single.dispose(); mix?.dispose(); throw error; }
}
