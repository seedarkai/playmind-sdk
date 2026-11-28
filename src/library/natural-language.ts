import { createHash } from 'node:crypto';
import { LIBRARY_MIX_TOPOLOGIES, libraryIdentity, libraryJson,
  type LibraryJson, type LibraryMixTopology } from './mix-session';

export interface PlayMindLanguageCore { coreId: string; label: string; familyLabel: string }
export interface PlayMindLanguageCapability {
  coreId: string;
  bound: boolean;
  contractDigest: string | null;
  topologies: readonly LibraryMixTopology[];
  presentationProfiles: readonly ('native' | 'film-fixed' | 'hybrid')[];
}
export interface PlayMindLanguageActor { principalId: string; actorId: string; authorizationVersion: string }
export interface PlayMindLanguageModelInput {
  schema: 'playmind-language-model-context-v1';
  text: string;
  catalogue: PlayMindLanguageCore[];
  availability: PlayMindLanguageCapability[];
  responseSchema: LibraryJson;
}
export interface PlayMindLanguageRuntimeRequest {
  schema: 'playmind-library-runtime-request-v1'; requestId: string;
  coreIds: string[]; topology: LibraryMixTopology; randomSeed: string; intent: string;
}
export interface PlayMindLanguageSession { close(): void }
export interface PlayMindLanguageOptions<Session extends PlayMindLanguageSession> {
  catalogue: readonly PlayMindLanguageCore[];
  infer(input: PlayMindLanguageModelInput, signal: AbortSignal): Promise<unknown>;
  authorize(context: unknown, signal: AbortSignal): Promise<PlayMindLanguageActor>;
  readAvailability(signal: AbortSignal): Promise<readonly PlayMindLanguageCapability[]>;
  runtime: { generateAndOpen(request: PlayMindLanguageRuntimeRequest, context: unknown, signal: AbortSignal): Promise<Session> };
}
interface LanguageRequest { schema: 'playmind-language-request-v1'; requestId: string; text: string; randomSeed: string }
interface Intent {
  schema: 'playmind-library-intent-v1'; disposition: 'plan' | 'clarify' | 'unsupported';
  coreIds: string[]; topology: LibraryMixTopology | null; mode: 'extend' | 'mix' | null;
  summary: string; question: string | null;
  constraints: { difficulty: 'introductory' | 'standard' | 'expert' | null;
    targetSessionSeconds: number | null; presentation: 'native' | 'film-fixed' | 'hybrid' | null };
  unsupportedRequests: string[];
}
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const exact = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).length === names.length && Object.keys(value).every(key => names.includes(key));
function obj(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('LANGUAGE_OBJECT_REQUIRED');
  return input as Record<string, unknown>;
}
const text = (value: unknown, limit: number): value is string => typeof value === 'string'
  && value.trim().length > 0 && value.length <= limit && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value);
function parseRequest(input: unknown): LanguageRequest {
  const data = obj(libraryJson(input, 16384));
  if (!exact(data, ['schema', 'requestId', 'text', 'randomSeed']) || data.schema !== 'playmind-language-request-v1'
      || !libraryIdentity(data.requestId) || !text(data.text, 1024) || !text(data.randomSeed, 128)) throw new Error('LANGUAGE_REQUEST_INVALID');
  return data as unknown as LanguageRequest;
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function validateActor(input: PlayMindLanguageActor) {
  if (!input || !libraryIdentity(input.principalId) || !libraryIdentity(input.actorId)
      || !libraryIdentity(input.authorizationVersion)) throw new Error('LANGUAGE_ACTOR_INVALID');
  return freeze({ ...input });
}
const sameActor = (a: PlayMindLanguageActor, b: PlayMindLanguageActor) => a.principalId === b.principalId
  && a.actorId === b.actorId && a.authorizationVersion === b.authorizationVersion;

export function playMindLanguageIntentSchema(coreIds: readonly string[]): LibraryJson {
  return libraryJson({ type: 'object', additionalProperties: false,
    required: ['schema', 'disposition', 'coreIds', 'topology', 'mode', 'summary', 'question', 'constraints', 'unsupportedRequests'],
    properties: {
      schema: { const: 'playmind-library-intent-v1' }, disposition: { enum: ['plan', 'clarify', 'unsupported'] },
      coreIds: { type: 'array', maxItems: 3, uniqueItems: true, items: { type: 'string', enum: [...coreIds] } },
      topology: { enum: [...LIBRARY_MIX_TOPOLOGIES, null] }, mode: { enum: ['extend', 'mix', null] },
      summary: { type: 'string', minLength: 1, maxLength: 240 },
      question: { type: ['string', 'null'], minLength: 1, maxLength: 240 },
      constraints: { type: 'object', additionalProperties: false,
        required: ['difficulty', 'targetSessionSeconds', 'presentation'], properties: {
          difficulty: { enum: ['introductory', 'standard', 'expert', null] },
          targetSessionSeconds: { type: ['integer', 'null'], minimum: 15, maximum: 300 },
          presentation: { enum: ['native', 'film-fixed', 'hybrid', null] },
        } },
      unsupportedRequests: { type: 'array', maxItems: 8, items: { type: 'string', minLength: 1, maxLength: 160 } },
    } });
}
function parseIntent(input: unknown, known: ReadonlySet<string>): Intent {
  const data = obj(libraryJson(input, 16384));
  if (!exact(data, ['schema', 'disposition', 'coreIds', 'topology', 'mode', 'summary', 'question', 'constraints', 'unsupportedRequests'])
      || data.schema !== 'playmind-library-intent-v1' || !['plan', 'clarify', 'unsupported'].includes(data.disposition as string)
      || !Array.isArray(data.coreIds) || data.coreIds.length > 3 || data.coreIds.some(id => typeof id !== 'string' || !known.has(id))
      || new Set(data.coreIds).size !== data.coreIds.length || !text(data.summary, 240)
      || data.question !== null && !text(data.question, 240)
      || !Array.isArray(data.unsupportedRequests) || data.unsupportedRequests.length > 8
      || data.unsupportedRequests.some(item => !text(item, 160))) throw new Error('LANGUAGE_INTENT_INVALID');
  const constraints = obj(data.constraints);
  if (!exact(constraints, ['difficulty', 'targetSessionSeconds', 'presentation'])
      || !['introductory', 'standard', 'expert', null].includes(constraints.difficulty as string | null)
      || constraints.targetSessionSeconds !== null && !(typeof constraints.targetSessionSeconds === 'number'
        && Number.isInteger(constraints.targetSessionSeconds) && constraints.targetSessionSeconds >= 15 && constraints.targetSessionSeconds <= 300)
      || !['native', 'film-fixed', 'hybrid', null].includes(constraints.presentation as string | null)) throw new Error('LANGUAGE_CONSTRAINTS_INVALID');
  if (data.disposition === 'plan') {
    if (!data.coreIds.length || !LIBRARY_MIX_TOPOLOGIES.includes(data.topology as LibraryMixTopology)
        || data.mode !== (data.coreIds.length === 1 ? 'extend' : 'mix') || data.question !== null
        || data.unsupportedRequests.length) throw new Error('LANGUAGE_PLAN_INCONSISTENT');
  } else if (data.coreIds.length || data.topology !== null || data.mode !== null
      || data.disposition === 'clarify' && !text(data.question, 240)
      || data.disposition === 'unsupported' && !data.unsupportedRequests.length) throw new Error('LANGUAGE_NONPLAN_INCONSISTENT');
  return freeze(data as unknown as Intent);
}

/** Semantic model selector. No keyword fallback, repair, code execution or automatic generation. */
export function createPlayMindNaturalLanguageRouter<Session extends PlayMindLanguageSession>(options: PlayMindLanguageOptions<Session>) {
  const catalogue = options.catalogue.map(core => ({ ...core }));
  const known = new Set<string>();
  for (const core of catalogue) {
    const match = /^G(\d{2})-(\d{2})$/.exec(core.coreId);
    if (!match || +match[1] < 1 || +match[1] > 20 || +match[2] < 1 || +match[2] > 12
        || known.has(core.coreId) || !text(core.label, 120) || !text(core.familyLabel, 120)) throw new Error('LANGUAGE_CATALOGUE_INVALID');
    known.add(core.coreId);
  }
  if (known.size !== 240) throw new Error('LANGUAGE_FULL_CATALOGUE_REQUIRED');
  freeze(catalogue);
  const responseSchema = freeze(playMindLanguageIntentSchema([...known]));
  type Plan = { schema: 'playmind-language-plan-v1'; planId: string; interpretation: Intent;
    execution: { allowed: boolean; blockers: string[] }; modelInvoked: true; gameplayExecuted: false;
    publication: 'blocked'; rewardsGranted: false };
  const plans = new Map<string, { actor: PlayMindLanguageActor; fingerprint: string; expires: number;
    capabilityDigest: string; runtimeRequest: PlayMindLanguageRuntimeRequest | null; plan: Plan;
    opening: boolean; attempted: boolean }>();
  let busy = false;
  const alive = (signal: AbortSignal) => { if (signal.aborted) throw new Error('LANGUAGE_ABORTED'); };
  async function authorize(context: unknown, signal: AbortSignal, prior?: PlayMindLanguageActor) {
    alive(signal); const actor = validateActor(await options.authorize(context, signal)); alive(signal);
    if (prior && !sameActor(prior, actor)) throw new Error('LANGUAGE_AUTHORIZATION_CHANGED');
    return actor;
  }
  async function availability(signal: AbortSignal) {
    alive(signal); const source = await options.readAvailability(signal); alive(signal);
    if (source.length > 240) throw new Error('LANGUAGE_CAPABILITY_BOUND');
    const result = new Map<string, PlayMindLanguageCapability>();
    for (const value of source) {
      if (!known.has(value.coreId) || result.has(value.coreId) || typeof value.bound !== 'boolean'
          || value.bound && !sha(value.contractDigest) || !value.bound && value.contractDigest !== null
          || !Array.isArray(value.topologies) || value.topologies.length > 7
          || value.topologies.some(topology => !LIBRARY_MIX_TOPOLOGIES.includes(topology))
          || !Array.isArray(value.presentationProfiles) || value.presentationProfiles.length > 3
          || value.presentationProfiles.some(profile => !['native', 'film-fixed', 'hybrid'].includes(profile))) throw new Error('LANGUAGE_CAPABILITY_INVALID');
      result.set(value.coreId, freeze({ coreId: value.coreId, bound: value.bound, contractDigest: value.contractDigest,
        topologies: [...value.topologies].sort(), presentationProfiles: [...value.presentationProfiles].sort() }));
    }
    return result;
  }
  const selectedCaps = (ids: readonly string[], caps: ReadonlyMap<string, PlayMindLanguageCapability>) =>
    ids.map(coreId => caps.get(coreId) ?? { coreId, bound: false, contractDigest: null, topologies: [], presentationProfiles: [] });
  const sweep = () => { for (const [id, entry] of plans) if (!entry.opening && entry.expires < Date.now()) plans.delete(id); };
  return Object.freeze({
    async interpret(input: unknown, context: unknown, signal: AbortSignal): Promise<Plan> {
      if (busy) throw new Error('LANGUAGE_INFERENCE_BUSY');
      busy = true;
      try {
        const request = parseRequest(input), actor = await authorize(context, signal), fingerprint = hash(request);
        const planId = `language-${hash({ principal: actor.principalId, actor: actor.actorId, requestId: request.requestId })}`;
        sweep();
        const existing = plans.get(planId);
        if (existing) {
          if (existing.fingerprint !== fingerprint || !sameActor(existing.actor, actor)) throw new Error('LANGUAGE_REQUEST_CONFLICT');
          return existing.plan;
        }
        if (plans.size >= 128) throw new Error('LANGUAGE_PLAN_CAPACITY');
        const before = await availability(signal);
        const generated = await options.infer({ schema: 'playmind-language-model-context-v1', text: request.text,
          catalogue: catalogue.map(core => ({ ...core })), availability: [...before.values()], responseSchema }, signal);
        await authorize(context, signal, actor);
        const intent = parseIntent(generated, known), current = await availability(signal);
        const selected = selectedCaps(intent.coreIds, current), blockers: string[] = [];
        if (intent.disposition !== 'plan') blockers.push(intent.disposition === 'clarify' ? 'PLAYER_CLARIFICATION_REQUIRED' : 'REQUEST_UNSUPPORTED');
        for (const cap of selected) {
          if (!cap.bound) blockers.push(`NATIVE_HOST_NOT_BOUND:${cap.coreId}`);
          else if (!cap.topologies.includes(intent.topology!)) blockers.push(`TOPOLOGY_UNAVAILABLE:${cap.coreId}`);
          const presentation = intent.constraints.presentation;
          if (presentation && !cap.presentationProfiles.includes(presentation)) blockers.push(`PRESENTATION_UNAVAILABLE:${cap.coreId}`);
        }
        const encodedIntent = JSON.stringify({ playerText: request.text, interpretedSummary: intent.summary, constraints: intent.constraints });
        if (encodedIntent.length > 2048) blockers.push('STRUCTURED_INTENT_TOO_LARGE');
        const runtimeRequest: PlayMindLanguageRuntimeRequest | null = intent.disposition === 'plan' ? {
          schema: 'playmind-library-runtime-request-v1', requestId: request.requestId, coreIds: [...intent.coreIds],
          topology: intent.topology!, randomSeed: request.randomSeed, intent: encodedIntent,
        } : null;
        await authorize(context, signal, actor);
        const plan: Plan = freeze({ schema: 'playmind-language-plan-v1', planId, interpretation: intent,
          execution: { allowed: blockers.length === 0, blockers }, modelInvoked: true, gameplayExecuted: false,
          publication: 'blocked', rewardsGranted: false });
        plans.set(planId, { actor, fingerprint, expires: Date.now() + 10 * 60 * 1000, capabilityDigest: hash(selected),
          runtimeRequest, plan, opening: false, attempted: false });
        return plan;
      } finally { busy = false; }
    },
    async openPlan(planId: string, context: unknown, signal: AbortSignal): Promise<Session> {
      if (!libraryIdentity(planId)) throw new Error('LANGUAGE_PLAN_ID_INVALID');
      const entry = plans.get(planId);
      if (!entry || entry.expires < Date.now()) throw new Error('LANGUAGE_PLAN_EXPIRED_OR_UNKNOWN');
      if (entry.opening || entry.attempted) throw new Error('LANGUAGE_PLAN_ALREADY_ATTEMPTED');
      entry.opening = true;
      let opened: Session | null = null;
      try {
        await authorize(context, signal, entry.actor);
        if (!entry.plan.execution.allowed || !entry.runtimeRequest) throw new Error('LANGUAGE_PLAN_BLOCKED');
        const current = await availability(signal);
        if (hash(selectedCaps(entry.runtimeRequest.coreIds, current)) !== entry.capabilityDigest) throw new Error('LANGUAGE_CAPABILITIES_CHANGED');
        if (entry.expires < Date.now()) throw new Error('LANGUAGE_PLAN_EXPIRED');
        entry.attempted = true;
        opened = await options.runtime.generateAndOpen(structuredClone(entry.runtimeRequest), context, signal);
        await authorize(context, signal, entry.actor);
        return opened;
      } catch (error) { if (opened) opened.close(); throw error; }
      finally { entry.opening = false; }
    },
  });
}
