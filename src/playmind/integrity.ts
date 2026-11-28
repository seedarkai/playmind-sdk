import { createHash } from 'node:crypto';

/** Canonical JSON for this candidate. Not a signature or ownership proof. */
export function canonicalPlayMindJson(value: unknown): string {
  const normalize = (item: unknown): unknown => {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return item;
    if (typeof item === 'number' && Number.isFinite(item)) return item;
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') return Object.fromEntries(Object.keys(item).sort().map(key => [key, normalize((item as Record<string, unknown>)[key])]));
    throw new Error('CANONICAL_JSON_VALUE_INVALID');
  };
  return JSON.stringify(normalize(value));
}
export function playMindDigest(value: unknown): string {
  return createHash('sha256').update(canonicalPlayMindJson(value)).digest('hex');
}
