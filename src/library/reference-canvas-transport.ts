/** Browser-only JSON transport. No model, rule, Node or server imports. */
import type { ReferenceCanvasCommand, ReferenceCanvasReply } from './reference-canvas-client';

export interface ReferenceCanvasTransportOptions {
  endpoint: string;
  allowLoopbackHttpForDevelopment?: boolean;
  fetch: typeof fetch;
  // Current app bearer token, supplied by the host; never stored or logged here.
  authorization(signal: AbortSignal): Promise<string>;
}
export function createReferenceCanvasTransport(options: ReferenceCanvasTransportOptions) {
  const endpoint = new URL(options.endpoint);
  const development = options.allowLoopbackHttpForDevelopment === true && endpoint.protocol === 'http:'
    && ['127.0.0.1', '[::1]'].includes(endpoint.hostname);
  if ((!development && endpoint.protocol !== 'https:') || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('reference-client-endpoint-invalid');
  }
  const url = endpoint.href, fetchHost = options.fetch, authorization = options.authorization;
  const operations = new Set<AbortController>(); let disposed = false;
  async function call(input: unknown): Promise<unknown> {
    if (disposed) throw new Error('reference-client-closed');
    const controller = new AbortController(); operations.add(controller);
    const timer = setTimeout(() => controller.abort(), 95000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const cancel = () => { if (reader) void reader.cancel().catch(() => undefined); };
    controller.signal.addEventListener('abort', cancel, { once: true });
    function live() { if (disposed || controller.signal.aborted) throw new Error('reference-client-cancelled'); }
    try {
      live(); const token = await authorization(controller.signal); live();
      if (typeof token !== 'string' || !/^Bearer \S+$/.test(token) || token.length > 4096 || /[\r\n\u0000]/.test(token)) throw new Error('reference-client-auth');
      const body = JSON.stringify(input);
      if (new TextEncoder().encode(body).byteLength > 32768) throw new Error('reference-client-request-limit');
      const response = await fetchHost(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: token, Accept: 'application/json' },
        body, signal: controller.signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
      });
      live();
      if (!response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel().catch(() => undefined); throw new Error('reference-client-response');
      }
      reader = response.body.getReader(); const decoder = new TextDecoder('utf-8', { fatal: true });
      let size = 0, text = '';
      for (;;) {
        const chunk = await reader.read(); live(); if (chunk.done) break;
        size += chunk.value.byteLength; if (size > 131072) throw new Error('reference-client-response-limit');
        text += decoder.decode(chunk.value, { stream: true });
      }
      text += decoder.decode();
      const envelope: unknown = JSON.parse(text);
      if (!response.ok || !envelope || typeof envelope !== 'object' || Array.isArray(envelope)
        || (envelope as { ok?: unknown }).ok !== true || !Object.prototype.hasOwnProperty.call(envelope, 'result')) {
        throw new Error('reference-client-operation-rejected');
      }
      return (envelope as { result: unknown }).result;
    } catch {
      cancel(); throw new Error('reference-request-failed-no-automatic-retry');
    } finally {
      clearTimeout(timer); operations.delete(controller); controller.signal.removeEventListener('abort', cancel); reader?.releaseLock();
    }
  }
  function session(value: unknown): ReferenceCanvasReply {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('reference-client-session');
    const result = value as ReferenceCanvasReply;
    if (typeof result.sessionId !== 'string' || !/^[a-f0-9]{64}$/.test(result.sessionId) || !result.snapshot
      || !['playing', 'paused', 'won', 'lost'].includes(result.snapshot.phase) || !Object.prototype.hasOwnProperty.call(result.snapshot, 'view')) {
      throw new Error('reference-client-session');
    }
    return result;
  }
  return {
    async generate(target: 'single' | 'mix', request: unknown): Promise<ReferenceCanvasReply> { return session(await call({ target, operation: 'generate', request })); },
    async send(command: ReferenceCanvasCommand): Promise<ReferenceCanvasReply> { return session(await call(command)); },
    async snapshot(target: 'single' | 'mix', sessionId: string): Promise<ReferenceCanvasReply> { return session(await call({ target, operation: 'snapshot', sessionId })); },
    async close(target: 'single' | 'mix', sessionId: string): Promise<void> { await call({ target, operation: 'close', sessionId }); },
    dispose() { if (!disposed) { disposed = true; for (const operation of operations) operation.abort(); operations.clear(); } },
  };
}
