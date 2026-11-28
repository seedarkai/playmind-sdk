import { INTERACTION_GAMEPLAY_PROTOCOL } from "../interaction-gameplay-contract";
import type { InteractionGenerationRequest } from "../interaction-gameplay-contract";
import { SGMQ_MIX_TOPOLOGIES } from "../gameplay-quantization";

export class PlayMindRequestError extends Error {
  constructor(public readonly code: string, public readonly status: number = 400,
    public readonly retryAfterSeconds?: number) { super(code); }
}

const FIELDS = new Set(["protocol", "requestId", "randomSeed", "surface", "worldRole", "intent", "primaryAtomId", "supportingAtomIds", "topology", "targetSessionSeconds", "difficulty", "recentSemanticFingerprints"]);
const ROLES = ["portable-activity", "venue-activity", "persistent-business", "personal-world", "big-world", "learning-world"];
const ID = /^[A-Za-z0-9._:-]{1,128}$/;
export const validPlayMindIdentity = (value: unknown): value is string => typeof value === "string" && ID.test(value);

export function parsePlayMindRequest(text: string): InteractionGenerationRequest {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > 16384) throw new PlayMindRequestError("REQUEST_TOO_LARGE", 413);
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new PlayMindRequestError("REQUEST_INVALID_JSON"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PlayMindRequestError("REQUEST_OBJECT_REQUIRED");
  const data = value as Record<string, unknown>;
  if (Object.keys(data).length !== FIELDS.size || Object.keys(data).some(key => !FIELDS.has(key))) throw new PlayMindRequestError("REQUEST_FIELDS_INVALID");
  if (data.protocol !== INTERACTION_GAMEPLAY_PROTOCOL) throw new PlayMindRequestError("PROTOCOL_UNSUPPORTED");
  if (!validPlayMindIdentity(data.requestId) || !validPlayMindIdentity(data.primaryAtomId)) throw new PlayMindRequestError("REQUEST_IDENTITY_INVALID");
  if (typeof data.randomSeed !== "string" || !data.randomSeed.trim() || data.randomSeed.length > 128 || /[\u0000-\u001f]/.test(data.randomSeed)) throw new PlayMindRequestError("RANDOM_SEED_INVALID");
  if (typeof data.intent !== "string" || !data.intent.trim() || data.intent.length > 800) throw new PlayMindRequestError("INTENT_INVALID");
  if (typeof data.surface !== "string" || !["feed", "personal-room", "community-land"].includes(data.surface)) throw new PlayMindRequestError("SURFACE_INVALID");
  if (typeof data.worldRole !== "string" || !ROLES.includes(data.worldRole)) throw new PlayMindRequestError("WORLD_ROLE_INVALID");
  if (typeof data.topology !== "string" || !(SGMQ_MIX_TOPOLOGIES as readonly string[]).includes(data.topology)) throw new PlayMindRequestError("TOPOLOGY_INVALID");
  if (typeof data.difficulty !== "string" || !["introductory", "standard", "advanced"].includes(data.difficulty)) throw new PlayMindRequestError("DIFFICULTY_INVALID");
  if (!Number.isSafeInteger(data.targetSessionSeconds) || Number(data.targetSessionSeconds) < 10 || Number(data.targetSessionSeconds) > 600) throw new PlayMindRequestError("SESSION_BUDGET_INVALID");
  if (!Array.isArray(data.supportingAtomIds) || data.supportingAtomIds.length > 2 || !data.supportingAtomIds.every(validPlayMindIdentity)) throw new PlayMindRequestError("SUPPORTING_ATOMS_INVALID");
  const atoms = [data.primaryAtomId, ...data.supportingAtomIds];
  if (new Set(atoms).size !== atoms.length) throw new PlayMindRequestError("DUPLICATE_ATOMS");
  if (!Array.isArray(data.recentSemanticFingerprints) || data.recentSemanticFingerprints.length > 32 || data.recentSemanticFingerprints.some(item => typeof item !== "string" || !item.length || item.length > 256)) throw new PlayMindRequestError("RECENT_FINGERPRINTS_INVALID");
  // No defaults/coercions. All protocol fields have been checked above.
  return data as unknown as InteractionGenerationRequest;
}
