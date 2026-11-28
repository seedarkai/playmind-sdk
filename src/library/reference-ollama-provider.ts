import {
  ConfiguredReferenceModel, ReferenceGenerationError, ReferenceGenerationOptions,
  ReferenceInferenceRequest, createReferenceGenerationService,
} from './reference-generation-service';

export interface ReferenceOllamaOptions {
  // Explicit numeric loopback origin only, for example http://127.0.0.1:11434.
  // No DNS hostnames, credentials, path, remote host or default endpoint.
  baseUrl: string;
  model: ConfiguredReferenceModel;
  fetch: typeof fetch;
  // Trusted host policy must verify local-only worker configuration, cloud
  // disablement and scheduling. A loopback URL alone cannot prove locality.
  assertLocalExecution(model: Readonly<ConfiguredReferenceModel>, signal: AbortSignal): Promise<boolean>;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function bytes(text: string): number {
  let count = 0;
  for (const character of text) {
    const value = character.codePointAt(0)!;
    count += value < 128 ? 1 : value < 2048 ? 2 : value < 65536 ? 3 : 4;
  }
  return count;
}

export function createReferenceOllamaProvider(options: ReferenceOllamaOptions) {
  const base = new URL(options.baseUrl);
  if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname)
    || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('reference-ollama-loopback-origin-required');
  }
  const configured = options.model;
  if (!configured || typeof configured.name !== 'string' || !configured.name.trim()
    || configured.name.length > 128 || /[\r\n\u0000]/.test(configured.name)
    || !/^[a-f0-9]{64}$/.test(configured.artifactSha256)
    || configured.execution !== 'local-only') throw new Error('reference-ollama-model-configuration');
  const origin = base.origin;
  const model: Readonly<ConfiguredReferenceModel> = Object.freeze({ ...configured });
  const fetchLocal = options.fetch;
  const assertLocalExecution = options.assertLocalExecution;
  let inferenceBusy = false;

  function live(signal: AbortSignal) {
    if (signal.aborted) throw new ReferenceGenerationError(408, 'reference-local-request-cancelled');
  }
  function sameModel(candidate: Readonly<ConfiguredReferenceModel>): boolean {
    return candidate.name === model.name && candidate.artifactSha256 === model.artifactSha256
      && candidate.execution === 'local-only';
  }
  async function requireLocal(signal: AbortSignal) {
    live(signal);
    if (!await assertLocalExecution(model, signal)) {
      throw new ReferenceGenerationError(503, 'reference-local-execution-not-admitted');
    }
    live(signal);
  }

  async function requestJson(path: '/api/tags' | '/api/chat', body: string | null,
    limit: number, timeoutMs: number, parent: AbortSignal): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    parent.addEventListener('abort', abort, { once: true });
    if (parent.aborted) controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const cancel = () => { if (reader) void reader.cancel().catch(() => undefined); };
    controller.signal.addEventListener('abort', cancel, { once: true });
    try {
      live(controller.signal);
      const response = await fetchLocal(origin + path, {
        method: body === null ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...(body === null ? {} : { body }),
        redirect: 'error', credentials: 'omit', cache: 'no-store', signal: controller.signal,
      });
      live(controller.signal);
      if (!response.ok || !response.body
        || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel().catch(() => undefined);
        throw new ReferenceGenerationError(503, 'reference-local-response-invalid');
      }
      const advertised = response.headers.get('content-length');
      if (advertised !== null && (!/^\d+$/.test(advertised) || Number(advertised) > limit)) {
        await response.body.cancel().catch(() => undefined);
        throw new ReferenceGenerationError(503, 'reference-local-response-limit');
      }
      reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let count = 0;
      let text = '';
      for (;;) {
        const part = await reader.read();
        live(controller.signal);
        if (part.done) break;
        count += part.value.byteLength;
        if (count > limit) throw new ReferenceGenerationError(503, 'reference-local-response-limit');
        text += decoder.decode(part.value, { stream: true });
      }
      text += decoder.decode();
      return JSON.parse(text) as unknown;
    } catch (error) {
      cancel();
      live(parent);
      if (controller.signal.aborted) throw new ReferenceGenerationError(504, 'reference-local-request-timeout');
      if (error instanceof ReferenceGenerationError) throw error;
      throw new ReferenceGenerationError(503, 'reference-local-request-failed');
    } finally {
      clearTimeout(timer);
      parent.removeEventListener('abort', abort);
      controller.signal.removeEventListener('abort', cancel);
      reader?.releaseLock();
    }
  }

  async function admitModel(candidate: Readonly<ConfiguredReferenceModel>, signal: AbortSignal): Promise<boolean> {
    if (!sameModel(candidate)) return false;
    await requireLocal(signal);
    const response = await requestJson('/api/tags', null, 524288, 10000, signal);
    live(signal);
    if (!record(response) || !Array.isArray(response.models) || response.models.length > 256) return false;
    const matches = response.models.filter(row => record(row) && row.name === model.name);
    if (matches.length !== 1 || !record(matches[0]) || typeof matches[0].digest !== 'string') return false;
    const digest = matches[0].digest.replace(/^sha256:/, '');
    return /^[a-f0-9]{64}$/.test(digest) && digest === model.artifactSha256;
  }

  async function infer(request: ReferenceInferenceRequest, signal: AbortSignal): Promise<string> {
    if (inferenceBusy) throw new ReferenceGenerationError(409, 'reference-local-inference-busy');
    inferenceBusy = true;
    try {
      if (!sameModel(request.model) || !['G02-01', 'G02-02', 'G02-03', 'G02-04'].includes(request.coreId)
        || typeof request.instructions !== 'string' || request.instructions.length > 8192
        || typeof request.input.text !== 'string' || request.input.text.length > 1024
        || typeof request.input.seed !== 'string' || request.input.seed.length > 128) {
        throw new ReferenceGenerationError(400, 'reference-local-input-invalid');
      }
      await requireLocal(signal);
      const schema = JSON.stringify(request.outputSchema);
      if (bytes(schema) > 16384) throw new ReferenceGenerationError(400, 'reference-local-schema-limit');
      const body = JSON.stringify({
        model: model.name, stream: false, format: request.outputSchema,
        messages: [
          { role: 'system', content: request.instructions + '\nOutput schema:\n' + schema },
          { role: 'user', content: JSON.stringify({ coreId: request.coreId, ...request.input }) },
        ],
        options: { temperature: 0, num_ctx: 8192, num_predict: 1024 },
      });
      const response = await requestJson('/api/chat', body, 131072, 70000, signal);
      live(signal);
      if (!record(response) || response.model !== model.name || response.done !== true
        || (response.done_reason !== undefined && response.done_reason !== 'stop')
        || !record(response.message) || response.message.role !== 'assistant'
        || typeof response.message.content !== 'string'
        || response.message.content.length > 16384 || bytes(response.message.content) > 16384
        || (response.message.tool_calls !== undefined
          && (!Array.isArray(response.message.tool_calls) || response.message.tool_calls.length !== 0))) {
        throw new ReferenceGenerationError(422, 'reference-local-output-invalid');
      }
      return response.message.content;
    } finally { inferenceBusy = false; }
  }

  // Consume these callbacks together through the generation service so that
  // worker/model admission runs before and after every inference.
  return { model, admitModel, infer };
}

export function createOllamaReferenceGenerationService(
  options: ReferenceOllamaOptions & Pick<ReferenceGenerationOptions, 'crypto' | 'authorize'>,
) {
  const provider = createReferenceOllamaProvider(options);
  return createReferenceGenerationService({
    ...provider, crypto: options.crypto, authorize: options.authorize,
  });
}
