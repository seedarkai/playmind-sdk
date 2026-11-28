/** Unmounted JSON handler. Host supplies real authentication, rate limits and TLS. */
import { ReferenceGenerationError, createReferenceGenerationService } from './reference-generation-service';
import type { createReferenceMixGenerationService } from './reference-mix-service';
import { copyReferenceValue, referenceObject } from './four-core-reference';

export interface ReferenceHttpOptions {
  endpoint: string;
  allowLoopbackHttpForDevelopment?: boolean;
  single: ReturnType<typeof createReferenceGenerationService>;
  mix: ReturnType<typeof createReferenceMixGenerationService>;
  admitRequest(request: Request, signal: AbortSignal): Promise<boolean>;
  // Resolve credentials from trusted transport, never from JSON actor/role fields.
  resolveActor(request: Request, signal: AbortSignal): Promise<unknown>;
}
export function createReferenceGenerationHttpHandler(options: ReferenceHttpOptions) {
  const endpoint = new URL(options.endpoint);
  const development = options.allowLoopbackHttpForDevelopment === true
    && endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(endpoint.hostname);
  if ((!development && endpoint.protocol !== 'https:') || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('reference-http-endpoint-invalid');
  }
  const expected = endpoint.href, single = options.single, mix = options.mix;
  const admit = options.admitRequest, resolveActor = options.resolveActor;
  function reply(status: number, value: unknown, allow = false) {
    const body = JSON.stringify(value);
    if (new TextEncoder().encode(body).byteLength > 131072) {
      return new Response('{"ok":false,"error":{"code":"reference-response-limit"}}', { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    return new Response(body, { status, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      ...(allow ? { Allow: 'POST' } : {}),
    } });
  }
  return async (request: Request): Promise<Response> => {
    if (request.url !== expected) return reply(404, { ok: false, error: { code: 'reference-route-unavailable' } });
    if (request.method !== 'POST') return reply(405, { ok: false, error: { code: 'reference-post-required' } }, true);
    const controller = new AbortController(), abort = () => controller.abort();
    request.signal.addEventListener('abort', abort, { once: true });
    if (request.signal.aborted) controller.abort();
    const timer = setTimeout(abort, 100000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const cancel = () => { if (reader) void reader.cancel().catch(() => undefined); };
    controller.signal.addEventListener('abort', cancel, { once: true });
    const signal = controller.signal;
    function live() { if (signal.aborted) throw new ReferenceGenerationError(408, 'reference-http-cancelled'); }
    try {
      live(); if (!await admit(request, signal)) throw new ReferenceGenerationError(429, 'reference-http-throttled'); live();
      const actor = await resolveActor(request, signal); live();
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
        || request.headers.has('content-encoding')) throw new ReferenceGenerationError(415, 'reference-json-required');
      if (!request.body) throw new ReferenceGenerationError(400, 'reference-json-required');
      reader = request.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let size = 0, text = '';
      for (;;) {
        const chunk = await reader.read(); live(); if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 32768) throw new ReferenceGenerationError(413, 'reference-request-limit');
        text += decoder.decode(chunk.value, { stream: true });
      }
      text += decoder.decode();
      let input: Record<string, unknown>;
      try {
        const value = copyReferenceValue(JSON.parse(text));
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object');
        input = value;
      } catch { throw new ReferenceGenerationError(400, 'reference-request-json'); }
      if (input.target !== 'single' && input.target !== 'mix') throw new ReferenceGenerationError(400, 'reference-target-invalid');
      const service = input.target === 'single' ? single : mix;
      let result: unknown;
      try {
        if (input.operation === 'generate') {
          referenceObject(input, ['target', 'operation', 'request']);
          result = await service.generate(actor, input.request, signal);
        } else {
          if (typeof input.sessionId !== 'string' || !/^[a-f0-9]{64}$/.test(input.sessionId)) throw new ReferenceGenerationError(400, 'reference-session-id');
          if (input.operation === 'snapshot' || input.operation === 'close') {
            referenceObject(input, ['target', 'operation', 'sessionId']);
            result = input.operation === 'snapshot' ? await service.snapshot(actor, input.sessionId, signal)
              : (await service.close(actor, input.sessionId, signal), { closed: true });
          } else {
            if (typeof input.commandId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(input.commandId)) throw new ReferenceGenerationError(400, 'reference-command-id');
            if (input.operation === 'dispatch') {
              referenceObject(input, ['target', 'operation', 'sessionId', 'commandId', 'action']);
              result = await service.dispatch(actor, input.sessionId, input.commandId, input.action, signal);
            } else if (input.operation === 'pause') {
              referenceObject(input, ['target', 'operation', 'sessionId', 'commandId', 'paused']);
              if (typeof input.paused !== 'boolean') throw new ReferenceGenerationError(400, 'reference-pause-invalid');
              result = await service.pause(actor, input.sessionId, input.commandId, input.paused, signal);
            } else if (input.operation === 'restart') {
              referenceObject(input, ['target', 'operation', 'sessionId', 'commandId']);
              result = await service.restart(actor, input.sessionId, input.commandId, signal);
            } else throw new ReferenceGenerationError(400, 'reference-operation-invalid');
          }
        }
      } catch (error) {
        if (error instanceof ReferenceGenerationError) throw error;
        throw new ReferenceGenerationError(400, 'reference-operation-rejected');
      }
      live(); return reply(200, { ok: true, result });
    } catch (error) {
      cancel();
      if (signal.aborted) return reply(408, { ok: false, error: { code: 'reference-http-cancelled' } });
      if (error instanceof ReferenceGenerationError) return reply(error.status, { ok: false, error: { code: error.code } });
      return reply(503, { ok: false, error: { code: 'reference-http-unavailable' } });
    } finally {
      clearTimeout(timer); request.signal.removeEventListener('abort', abort);
      controller.signal.removeEventListener('abort', cancel); reader?.releaseLock();
    }
  };
}
