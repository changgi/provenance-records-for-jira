import { sha256Hex } from './sha256.js';

/**
 * Tamper-evident audit trail.
 *
 * Every decision, hold and override is appended as a hash-chained entry:
 * hash = SHA-256(seq | at | actor | action | details | previousHash).
 *
 * Because the chain is computed locally from the entry that came before it, any
 * later edit to an earlier entry breaks every hash after it, and `verifyChain`
 * reports exactly where. Records officers can hand the chain to an auditor or an
 * AI agent and let them verify it without trusting the app.
 */

export const GENESIS_HASH = '0'.repeat(64);

function canonical(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

export function hashEntry(entry) {
  return sha256Hex(`${entry.seq}|${entry.at}|${entry.actor}|${entry.action}|${canonical(entry.details)}|${entry.prevHash || GENESIS_HASH}`);
}

export function appendEntry(chain, { actor, action, details, at }) {
  const previous = chain && chain.length ? chain[chain.length - 1] : null;
  const entry = {
    seq: previous ? previous.seq + 1 : 1,
    at: at || new Date().toISOString(),
    actor: actor || 'unknown',
    action,
    details: details || {},
    prevHash: previous ? previous.hash : GENESIS_HASH,
  };
  entry.hash = hashEntry(entry);
  return [...(chain || []), entry];
}

export function verifyChain(chain) {
  if (!Array.isArray(chain) || chain.length === 0) return { valid: true, length: 0, brokenAt: null };
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < chain.length; i += 1) {
    const entry = chain[i];
    if (entry.seq !== i + 1) return { valid: false, length: chain.length, brokenAt: entry.seq ?? i + 1, reason: 'sequence gap' };
    if (entry.prevHash !== prevHash) return { valid: false, length: chain.length, brokenAt: entry.seq, reason: 'previous hash mismatch' };
    const expected = hashEntry(entry);
    if (expected !== entry.hash) return { valid: false, length: chain.length, brokenAt: entry.seq, reason: 'entry hash mismatch' };
    prevHash = entry.hash;
  }
  return { valid: true, length: chain.length, brokenAt: null, head: prevHash };
}

export function chainDigest(chain) {
  return chain && chain.length ? chain[chain.length - 1].hash : GENESIS_HASH;
}
