import { kvs } from '@forge/kvs';

/**
 * Forge storage layout (@forge/kvs, all keys namespaced by this app, so it works
 * on every site the app is installed on, with no external database):
 *
 *   rec#<issueKey>      the record: classification, anchor dates, hold, decisions
 *   aud#<issueKey>      the hash-chained audit trail for that record
 *   idx#records#<n>     register index, 100 rows per chunk
 *   cfg#site            settings (timezone, review window, defaults)
 *   cfg#schedule        organisation's imported retention schedule, if any
 *
 * The index is denormalised so the register page can be rendered with a handful
 * of reads instead of one read per issue.
 */

const RECORD = (key) => `rec#${key}`;
const AUDIT = (key) => `aud#${key}`;
const INDEX_CHUNK = (n) => `idx#records#${n}`;
const SETTINGS = 'cfg#site';
const SCHEDULE = 'cfg#schedule';

const CHUNK_SIZE = 100;
const MAX_CHUNKS = 40; // 4,000 records per site
const MAX_AUDIT_ENTRIES = 500;

export const DEFAULT_SETTINGS = {
  jurisdiction: 'DemoGov',
  timeZone: 'UTC',
  reviewWindowDays: 90,
  requireSecondReviewerForDestroy: true,
  siteLabel: '',
};

export async function getRecord(issueKey) {
  const value = await kvs.get(RECORD(issueKey));
  return value || null;
}

export async function putRecord(issueKey, record) {
  await kvs.set(RECORD(issueKey), record);
  return record;
}

export async function getAudit(issueKey) {
  const value = await kvs.get(AUDIT(issueKey));
  return Array.isArray(value) ? value : [];
}

export async function putAudit(issueKey, chain) {
  if (chain.length > MAX_AUDIT_ENTRIES) {
    throw new Error(
      `The audit trail for ${issueKey} reached ${MAX_AUDIT_ENTRIES} entries. Export the record file before recording more decisions.`,
    );
  }
  await kvs.set(AUDIT(issueKey), chain);
  return chain;
}

export async function getSettings() {
  const value = await kvs.get(SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(value || {}) };
}

export async function putSettings(settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  await kvs.set(SETTINGS, merged);
  return merged;
}

export async function getScheduleOverride() {
  const value = await kvs.get(SCHEDULE);
  return value || null;
}

export async function putScheduleOverride(schedule) {
  await kvs.set(SCHEDULE, schedule);
  return schedule;
}

export async function deleteScheduleOverride() {
  await kvs.delete(SCHEDULE);
}

async function readIndexChunks() {
  const rows = [];
  for (let n = 0; n < MAX_CHUNKS; n += 1) {
    const chunk = await kvs.get(INDEX_CHUNK(n));
    if (!Array.isArray(chunk) || chunk.length === 0) break;
    rows.push(...chunk);
    if (chunk.length < CHUNK_SIZE) break;
  }
  return rows;
}

export async function listIndexRows() {
  return readIndexChunks();
}

/**
 * Upsert one register row. Computes the chunk that holds it from the issue key so
 * that re-classifying the same issue updates the existing row rather than
 * duplicating it.
 */
export async function upsertIndexRow(row) {
  const rows = await readIndexChunks();
  const existingIndex = rows.findIndex((item) => item.issueKey === row.issueKey);
  if (existingIndex >= 0) rows[existingIndex] = { ...rows[existingIndex], ...row };
  else rows.push(row);

  for (let n = 0; n < MAX_CHUNKS; n += 1) {
    const start = n * CHUNK_SIZE;
    const slice = rows.slice(start, start + CHUNK_SIZE);
    const existing = await kvs.get(INDEX_CHUNK(n));
    if (slice.length === 0) {
      if (Array.isArray(existing) && existing.length > 0) await kvs.delete(INDEX_CHUNK(n));
      break;
    }
    await kvs.set(INDEX_CHUNK(n), slice);
  }
  return row;
}

export function indexRowFrom(issueKey, record, { audit = [], projectKey, summary, auditValid = true } = {}) {
  return {
    issueKey,
    projectKey: projectKey || record?.projectKey || null,
    summary: (summary || record?.summary || '').slice(0, 120),
    entryCode: record?.classification?.code || null,
    closedOn: record?.closedOn || null,
    holdActive: Boolean(record?.hold?.active),
    holdReason: record?.hold?.reason ? String(record.hold.reason).slice(0, 80) : null,
    decision: record?.decided?.decision || null,
    decidedAt: record?.decided?.at || null,
    auditCount: audit.length,
    auditValid,
    updatedAt: record?.updatedAt || new Date().toISOString(),
  };
}

export const storageKeys = { RECORD, AUDIT, INDEX_CHUNK, SETTINGS, SCHEDULE, MAX_AUDIT_ENTRIES };
