import {
  FourCoreArtifact, FourCoreId, compileFourCoreReferenceDefinition, copyReferenceValue,
  fourCoreDefinitionSchema, openFourCoreReferenceArtifact, referenceObject,
} from './four-core-reference';
import { ReferenceJson, ReferencePhase, ReferenceSessionPort } from './reference-session-port';

export const REFERENCE_MIX_TOPOLOGIES = ['sequential', 'layered', 'embedded', 'economic', 'roles', 'spatial', 'meta'] as const;
export type ReferenceMixTopology = typeof REFERENCE_MIX_TOPOLOGIES[number];
export interface ReferenceMixContext { actorId: string; roleIds: readonly string[]; regionId: string | null }
export interface ReferenceMixAdmission {
  coreIds: readonly FourCoreId[];
  topology: ReferenceMixTopology;
  roleIds: readonly string[];
  regionIds: readonly string[];
}
interface Part { id: string; compiled: FourCoreArtifact }
interface Transfer { part: string; resource: string; amount: number }
interface Economy { initial: Array<{ resource: string; amount: number }>; costs: Transfer[]; yields: Transfer[] }
interface MixPlan {
  topology: ReferenceMixTopology; parts: Part[]; order: string[]; economy: Economy | null;
  roles: Array<{ part: string; role: string }>; regions: Array<{ part: string; region: string }>;
}
const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,15}$/.test(value);
const label = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(value);
function array(value: unknown, max = 24): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('reference-mix-array');
  return value;
}
function transfer(value: unknown, partIds: string[]): Transfer {
  const row = referenceObject(value, ['part', 'resource', 'amount']);
  if (!partIds.includes(row.part as string) || !id(row.resource) || !Number.isInteger(row.amount)
    || (row.amount as number) < 1 || (row.amount as number) > 1000) throw new Error('reference-mix-transfer');
  return { part: row.part as string, resource: row.resource, amount: row.amount as number };
}
function add(balance: Map<string, number>, resource: string, amount: number) {
  const next = (balance.get(resource) ?? 0) + amount;
  if (!Number.isSafeInteger(next) || next < 0 || next > 10000) throw new Error('reference-mix-resource-limit');
  balance.set(resource, next);
}
function parsePlan(input: unknown, admission: ReferenceMixAdmission): MixPlan {
  const value = referenceObject(copyReferenceValue(input), ['schema', 'topology', 'parts', 'order', 'economy', 'roles', 'regions']);
  if (value.schema !== 'playmind-reference-mix-v1' || value.topology !== admission.topology
    || !REFERENCE_MIX_TOPOLOGIES.includes(admission.topology)
    || admission.coreIds.length < 2 || admission.coreIds.length > 3
    || new Set(admission.coreIds).size !== admission.coreIds.length) throw new Error('reference-mix-contract');
  const parts = array(value.parts, 3).map(item => {
    const part = referenceObject(item, ['id', 'coreId', 'definition']);
    if (!id(part.id) || !admission.coreIds.includes(part.coreId as FourCoreId)) throw new Error('reference-mix-part');
    return { id: part.id, compiled: compileFourCoreReferenceDefinition(part.coreId as FourCoreId, part.definition) };
  });
  const partIds = parts.map(part => part.id);
  if (parts.length !== admission.coreIds.length || new Set(partIds).size !== parts.length
    || new Set(parts.map(part => part.compiled.coreId)).size !== parts.length) throw new Error('reference-mix-coverage');
  const order = array(value.order, 3);
  if (order.length !== parts.length || new Set(order).size !== parts.length
    || !order.every(part => typeof part === 'string' && partIds.includes(part))) throw new Error('reference-mix-order');
  const roles = array(value.roles, 3).map(item => {
    const row = referenceObject(item, ['part', 'role']);
    if (!partIds.includes(row.part as string) || !label(row.role) || !admission.roleIds.includes(row.role)) throw new Error('reference-mix-role');
    return { part: row.part as string, role: row.role };
  });
  const regions = array(value.regions, 3).map(item => {
    const row = referenceObject(item, ['part', 'region']);
    if (!partIds.includes(row.part as string) || !label(row.region) || !admission.regionIds.includes(row.region)) throw new Error('reference-mix-region');
    return { part: row.part as string, region: row.region };
  });
  if (admission.topology === 'roles' ? roles.length !== parts.length || new Set(roles.map(row => row.part)).size !== parts.length : roles.length !== 0) {
    throw new Error('reference-mix-role-coverage');
  }
  if (admission.topology === 'spatial' ? regions.length !== parts.length || new Set(regions.map(row => row.part)).size !== parts.length
    || new Set(regions.map(row => row.region)).size !== parts.length : regions.length !== 0) throw new Error('reference-mix-region-coverage');
  let economy: Economy | null = null;
  if (admission.topology === 'economic') {
    const economyValue = referenceObject(value.economy, ['initial', 'costs', 'yields']);
    const initial = array(economyValue.initial, 8).map(item => {
      const row = referenceObject(item, ['resource', 'amount']);
      if (!id(row.resource) || !Number.isInteger(row.amount) || (row.amount as number) < 0 || (row.amount as number) > 1000) throw new Error('reference-mix-initial-resource');
      return { resource: row.resource, amount: row.amount as number };
    });
    const costs = array(economyValue.costs).map(item => transfer(item, partIds));
    const yields = array(economyValue.yields).map(item => transfer(item, partIds));
    if (!costs.length || !yields.length || new Set(initial.map(row => row.resource)).size !== initial.length
      || [costs, yields].some(rows => new Set(rows.map(row => row.part + ':' + row.resource)).size !== rows.length)) throw new Error('reference-mix-economy-duplicates');
    const resources = new Set([...initial, ...costs, ...yields].map(row => row.resource));
    if (resources.size > 8) throw new Error('reference-mix-resource-count');
    const simulated = new Map(initial.map(row => [row.resource, row.amount]));
    for (const part of order as string[]) {
      for (const row of costs.filter(row => row.part === part)) add(simulated, row.resource, -row.amount);
      for (const row of yields.filter(row => row.part === part)) add(simulated, row.resource, row.amount);
    }
    economy = { initial, costs, yields };
  } else if (value.economy !== null) throw new Error('reference-mix-unexpected-economy');
  return { topology: admission.topology, parts, order: order as string[], economy, roles, regions };
}

interface World { cursor: number; stack: string[]; opened: Set<string>; won: Set<string>; balance: Map<string, number>; paused: boolean }
interface Saved { children: Map<string, unknown>; world: World; receipts: string[] }
export interface ReferenceMixReply { accepted: boolean; events: Array<{ id: string; amount: number }>; snapshot: { phase: ReferencePhase; view: ReferenceJson } }

export function createReferenceMixSession(input: unknown, options: ReferenceMixAdmission & { sessionId: string }) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(options.sessionId)) throw new Error('reference-mix-session-id');
  const sessionId = options.sessionId, plan = parsePlan(input, options);
  const ports = new Map<string, ReferenceSessionPort>();
  const tokens = new WeakMap<object, Saved>();
  let closed = false, receipts = new Set<string>();
  let world: World = {
    cursor: 0, stack: [plan.order[0]], opened: new Set(), won: new Set(),
    balance: new Map(plan.economy?.initial.map(row => [row.resource, row.amount]) ?? []), paused: false,
  };
  function live() { if (closed) throw new Error('reference-mix-closed'); }
  function close() { if (!closed) { closed = true; for (const port of ports.values()) port.close(); ports.clear(); receipts.clear(); } }
  function phase(): ReferencePhase {
    if ([...ports.values()].some(port => port.snapshot().phase === 'lost')) return 'lost';
    if (plan.parts.every(part => ports.get(part.id)!.snapshot().phase === 'won')) return 'won';
    return world.paused ? 'paused' : 'playing';
  }
  function active(part: string): boolean {
    if (plan.topology === 'embedded') return world.stack[world.stack.length - 1] === part;
    if (['sequential', 'meta', 'economic'].includes(plan.topology)) return plan.order[world.cursor] === part && world.opened.has(part);
    return true;
  }
  function activate() {
    const terminal = phase() === 'lost' || phase() === 'won';
    for (const [part, port] of ports) port.pause(terminal || world.paused || !active(part));
  }
  function openEconomic(part: string) {
    if (world.opened.has(part)) throw new Error('reference-mix-already-unlocked');
    for (const row of plan.economy!.costs.filter(row => row.part === part)) add(world.balance, row.resource, -row.amount);
    world.opened.add(part);
  }
  function cloneWorld(value: World): World {
    return { cursor: value.cursor, stack: [...value.stack], opened: new Set(value.opened), won: new Set(value.won), balance: new Map(value.balance), paused: value.paused };
  }
  function capture(): Saved {
    return { children: new Map([...ports].map(([part, port]) => [part, port.checkpoint()])), world: cloneWorld(world), receipts: [...receipts] };
  }
  function restoreSaved(saved: Saved) {
    try {
      for (const [part, token] of saved.children) ports.get(part)!.restore(token);
      world = cloneWorld(saved.world); receipts = new Set(saved.receipts);
    } catch (error) { close(); throw error; }
  }
  function snapshot(): { phase: ReferencePhase; view: ReferenceJson } {
    live();
    return { phase: phase(), view: copyReferenceValue({
      schema: 'playmind-reference-mix-view-v1', topology: plan.topology,
      parts: plan.parts.map(part => ({ id: part.id, coreId: part.compiled.coreId, active: active(part.id), snapshot: ports.get(part.id)!.snapshot() })),
      order: plan.order, cursor: world.cursor, stack: [...world.stack], opened: [...world.opened], completed: [...world.won],
      balance: [...world.balance].map(([resource, amount]) => ({ resource, amount })),
      costs: plan.economy?.costs ?? [], roles: plan.roles, regions: plan.regions,
      controls: { advance: plan.topology === 'meta', enter: plan.topology === 'embedded', unlock: plan.topology === 'economic', pause: true, restartSession: true },
      rewardAuthority: 'none-reference-only', rewardsGranted: false,
    }) };
  }
  function winEvents(): Array<{ id: string; amount: number }> {
    const events: Array<{ id: string; amount: number }> = [];
    for (const [part, port] of ports) if (port.snapshot().phase === 'won' && !world.won.has(part)) {
      world.won.add(part); events.push({ id: sessionId + ':' + part + ':won', amount: 1 });
      for (const row of plan.economy?.yields.filter(row => row.part === part) ?? []) add(world.balance, row.resource, row.amount);
    }
    if (plan.topology === 'sequential') while (world.cursor < plan.order.length - 1 && world.won.has(plan.order[world.cursor])) {
      world.cursor++; world.opened.add(plan.order[world.cursor]);
    }
    if (plan.topology === 'embedded') while (world.stack.length > 1 && world.won.has(world.stack[world.stack.length - 1])) world.stack.pop();
    return events;
  }
  function transaction(commandId: string, change: () => boolean): ReferenceMixReply {
    live();
    if (!label(commandId) || receipts.has(commandId)) throw new Error('reference-mix-command-duplicate-or-invalid');
    if (receipts.size >= 1024) throw new Error('reference-mix-command-capacity');
    receipts.add(commandId);
    const saved = capture();
    try {
      const accepted = change(), events = winEvents(); activate();
      return { accepted, events, snapshot: snapshot() };
    } catch (error) { restoreSaved(saved); throw error; }
  }
  try {
    for (const part of plan.parts) ports.set(part.id, openFourCoreReferenceArtifact(part.compiled, sessionId + ':' + part.id));
    if (plan.topology === 'economic') openEconomic(plan.order[0]);
    else if (['sequential', 'meta', 'embedded'].includes(plan.topology)) world.opened.add(plan.order[0]);
    else for (const part of plan.order) world.opened.add(part);
    activate();
  } catch (error) { close(); throw error; }

  return {
    snapshot,
    dispatch(commandId: string, inputAction: unknown, context: ReferenceMixContext): ReferenceMixReply {
      const action = copyReferenceValue(inputAction);
      return transaction(commandId, () => {
        if (phase() !== 'playing' || !label(context.actorId)) return false;
        const candidate = action && typeof action === 'object' && !Array.isArray(action) ? action : null;
        if (candidate?.kind === 'play') {
          const row = referenceObject(action, ['kind', 'part', 'action']);
          if (typeof row.part !== 'string' || !ports.has(row.part) || !active(row.part)) return false;
          if (plan.topology === 'roles' && !context.roleIds.includes(plan.roles.find(item => item.part === row.part)!.role)) return false;
          if (plan.topology === 'spatial' && context.regionId !== plan.regions.find(item => item.part === row.part)!.region) return false;
          return ports.get(row.part)!.dispatch(row.action).accepted;
        }
        const row = referenceObject(action, ['kind']);
        if (row.kind === 'advance' && plan.topology === 'meta' && world.won.has(plan.order[world.cursor]) && world.cursor < plan.order.length - 1) {
          world.cursor++; world.opened.add(plan.order[world.cursor]); return true;
        }
        if (row.kind === 'unlock' && plan.topology === 'economic' && world.won.has(plan.order[world.cursor]) && world.cursor < plan.order.length - 1) {
          openEconomic(plan.order[world.cursor + 1]); world.cursor++; return true;
        }
        if (row.kind === 'enter' && plan.topology === 'embedded') {
          const next = plan.order.find(part => !world.opened.has(part));
          if (!next) return false;
          world.opened.add(next); world.stack.push(next); return true;
        }
        return false;
      });
    },
    pause(commandId: string, paused: boolean): ReferenceMixReply {
      return transaction(commandId, () => {
        if (typeof paused !== 'boolean') throw new Error('reference-mix-pause');
        if (phase() === 'won' || phase() === 'lost') return false;
        world.paused = paused; return true;
      });
    },
    checkpoint(): unknown { live(); const token = Object.freeze({}); tokens.set(token, capture()); return token; },
    restore(token: unknown) { live(); if (!token || typeof token !== 'object' || !tokens.has(token)) throw new Error('reference-mix-foreign-checkpoint'); restoreSaved(tokens.get(token)!); },
    close,
  };
}

export function referenceMixOutputSchema(admission: ReferenceMixAdmission): ReferenceJson {
  const shortId = { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,15}$' };
  const transferSchema = { type: 'object', additionalProperties: false, required: ['part', 'resource', 'amount'], properties: {
    part: shortId, resource: shortId, amount: { type: 'integer', minimum: 1, maximum: 1000 },
  } };
  return { type: 'object', additionalProperties: false, required: ['schema', 'topology', 'parts', 'order', 'economy', 'roles', 'regions'], properties: {
    schema: { const: 'playmind-reference-mix-v1' }, topology: { const: admission.topology },
    parts: { type: 'array', minItems: admission.coreIds.length, maxItems: admission.coreIds.length, items: { oneOf: admission.coreIds.map(coreId => ({
      type: 'object', additionalProperties: false, required: ['id', 'coreId', 'definition'], properties: { id: shortId, coreId: { const: coreId }, definition: fourCoreDefinitionSchema(coreId) },
    })) } },
    order: { type: 'array', minItems: admission.coreIds.length, maxItems: admission.coreIds.length, uniqueItems: true, items: shortId },
    economy: admission.topology === 'economic' ? {
      type: 'object', additionalProperties: false, required: ['initial', 'costs', 'yields'], properties: {
        initial: { type: 'array', maxItems: 8, items: { type: 'object', additionalProperties: false, required: ['resource', 'amount'], properties: { resource: shortId, amount: { type: 'integer', minimum: 0, maximum: 1000 } } } },
        costs: { type: 'array', minItems: 1, maxItems: 24, items: transferSchema }, yields: { type: 'array', minItems: 1, maxItems: 24, items: transferSchema },
      },
    } : { type: 'null' },
    roles: { type: 'array', minItems: admission.topology === 'roles' ? admission.coreIds.length : 0, maxItems: admission.topology === 'roles' ? admission.coreIds.length : 0,
      items: { type: 'object', additionalProperties: false, required: ['part', 'role'], properties: { part: shortId, role: { type: 'string', enum: [...admission.roleIds] } } } },
    regions: { type: 'array', minItems: admission.topology === 'spatial' ? admission.coreIds.length : 0, maxItems: admission.topology === 'spatial' ? admission.coreIds.length : 0,
      items: { type: 'object', additionalProperties: false, required: ['part', 'region'], properties: { part: shortId, region: { type: 'string', enum: [...admission.regionIds] } } } },
  } };
}
