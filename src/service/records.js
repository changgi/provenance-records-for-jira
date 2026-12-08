import { loadSchedule, classifyText, getEntry, searchSchedule, validateSchedule, bundledSchedule } from '../core/classify.js';
import { computeDisposition, validateDecision, assertRationale, STATES } from '../core/disposition.js';
import { appendEntry, verifyChain, chainDigest } from '../core/audit.js';
import { buildRecordFile, renderRecordFileText, buildDecisionComment } from '../core/recordFile.js';
import { summarizeRegister } from '../core/register.js';
import { toISODate, todayInZone } from '../core/periods.js';
import {
  getRecord,
  putRecord,
  getAudit,
  putAudit,
  getSettings,
  putSettings,
  getScheduleOverride,
  putScheduleOverride,
  listIndexRows,
  upsertIndexRow,
  indexRowFrom,
} from '../store/index.js';
import { getIssue, addDecisionComment } from '../jira/client.js';

export async function loadContext() {
  const [settings, override] = await Promise.all([getSettings(), getScheduleOverride()]);
  const schedule = override && override.entries ? override : bundledSchedule;
  return { settings, schedule, index: loadSchedule(schedule) };
}

export function scheduleMeta(schedule) {
  return {
    scheduleId: schedule.scheduleId,
    version: schedule.version,
    jurisdiction: schedule.jurisdiction,
    title: schedule.title,
  };
}

async function syncIndex(issueKey, record, audit, extra = {}) {
  const row = indexRowFrom(issueKey, record, {
    audit,
    projectKey: record.projectKey,
    summary: record.summary,
    auditValid: verifyChain(audit).valid,
    ...extra,
  });
  await upsertIndexRow(row);
  return row;
}

/**
 * Classify an issue (or free text) and, when asked, save the result on the
 * record. Saving also imports the issue's own dates (closure from the resolution
 * date) so the disposition clock starts from real Jira data, never from a guess.
 */
export async function classify({ issueKey, text, save = false, actor = 'unknown' }) {
  const { index, schedule, settings } = await loadContext();
  let source = { key: issueKey, summary: null, description: '' };

  if (issueKey) {
    const issue = await getIssue(issueKey);
    source = {
      key: issue.key,
      summary: issue.summary,
      description: issue.description,
      projectKey: issue.projectKey,
      createdOn: issue.createdOn,
      closedOn: issue.closedOn,
      status: issue.status,
      issueType: issue.issueType,
      labels: issue.labels,
    };
  }

  const corpus = [text, source.summary, source.description].filter(Boolean).join('\n');
  const result = classifyText(corpus, index);

  if (!save || !issueKey) {
    return { result, source, saved: false };
  }

  const previous = (await getRecord(issueKey)) || { issueKey };
  const now = new Date().toISOString();
  const chosen = result.status === 'CLASSIFIED' ? result.best : null;

  const record = {
    ...previous,
    issueKey,
    summary: source.summary,
    projectKey: source.projectKey,
    createdOn: source.createdOn,
    closedOn: previous.closedOn || source.closedOn,
    reviewWindowDays: previous.reviewWindowDays || settings.reviewWindowDays,
    classification: chosen
      ? {
          status: 'CLASSIFIED',
          code: chosen.code,
          series: chosen.series,
          confidence: chosen.confidence,
          matched: chosen.matched,
          classifiedBy: actor,
          classifiedAt: now,
          method: 'keyword-evidence',
          source: text ? 'text' : 'issue',
        }
      : {
          status: 'UNCLASSIFIED',
          code: null,
          confidence: result.confidence,
          candidates: result.candidates.map((c) => ({ code: c.code, series: c.series, confidence: c.confidence })),
          classifiedBy: actor,
          classifiedAt: now,
          method: 'keyword-evidence',
          source: text ? 'text' : 'issue',
        },
    updatedAt: now,
    updatedBy: actor,
  };

  const chain = appendEntry(await getAudit(issueKey), {
    actor,
    action: chosen ? 'classify' : 'classify-unresolved',
    details: chosen
      ? { code: chosen.code, confidence: chosen.confidence, matched: chosen.matched }
      : { candidates: result.candidates.map((c) => c.code) },
  });

  await putRecord(issueKey, record);
  await putAudit(issueKey, chain);
  const row = await syncIndex(issueKey, record, chain);

  return { result, source, saved: true, record, row, schedule: scheduleMeta(schedule) };
}

/** Save a human-chosen series (the override path when the classifier is unsure). */
export async function assignSeries({ issueKey, code, actor = 'unknown', rationale }) {
  const { index, settings } = await loadContext();
  const entry = getEntry(code, index);
  if (!entry) throw new Error(`No series with code "${code}" in the current schedule.`);

  const issue = await getIssue(issueKey);
  const previous = (await getRecord(issueKey)) || { issueKey };
  const now = new Date().toISOString();
  const record = {
    ...previous,
    issueKey,
    summary: issue.summary,
    projectKey: issue.projectKey,
    createdOn: issue.createdOn,
    closedOn: previous.closedOn || issue.closedOn,
    reviewWindowDays: previous.reviewWindowDays || settings.reviewWindowDays,
    classification: {
      status: 'CLASSIFIED',
      code: entry.code,
      series: entry.series,
      confidence: 1,
      matched: ['assigned by a records officer'],
      classifiedBy: actor,
      classifiedAt: now,
      method: 'manual',
    },
    updatedAt: now,
    updatedBy: actor,
  };
  const chain = appendEntry(await getAudit(issueKey), {
    actor,
    action: 'assign-series',
    details: { code: entry.code, rationale: rationale || null },
  });
  await putRecord(issueKey, record);
  await putAudit(issueKey, chain);
  await syncIndex(issueKey, record, chain);
  return { entry, record };
}

export async function setClosedOn({ issueKey, closedOn, actor = 'unknown' }) {
  const date = toISODate(closedOn);
  if (!date) throw new Error(`"${closedOn}" is not a date I can read (expected YYYY-MM-DD).`);
  const record = (await getRecord(issueKey)) || { issueKey };
  const now = new Date().toISOString();
  const updated = { ...record, issueKey, closedOn: date, updatedAt: now, updatedBy: actor };
  const chain = appendEntry(await getAudit(issueKey), { actor, action: 'set-anchor-date', details: { closedOn: date } });
  await putRecord(issueKey, updated);
  await putAudit(issueKey, chain);
  await syncIndex(issueKey, updated, chain);
  return updated;
}

export async function review({ issueKey, asOf }) {
  const { index, schedule, settings } = await loadContext();
  const record = (await getRecord(issueKey)) || { issueKey };
  const entry = record.classification?.code ? getEntry(record.classification.code, index) : null;
  const audit = await getAudit(issueKey);
  const now = asOf || todayInZone(settings.timeZone);
  const file = buildRecordFile({
    issueKey,
    summary: record.summary,
    record,
    entry,
    audit,
    now,
    scheduleMeta: scheduleMeta(schedule),
  });
  return { file, record, entry, audit };
}

export async function decide({ issueKey, decision, rationale, override = false, actor = 'unknown', dryRun = false }) {
  const { index, schedule, settings } = await loadContext();
  const record = (await getRecord(issueKey)) || { issueKey };
  const entry = record.classification?.code ? getEntry(record.classification.code, index) : null;
  if (!entry) {
    return {
      ok: false,
      code: 'NOT_CLASSIFIED',
      message: 'This issue has no record series yet. Classify it against the schedule before recording a disposition.',
    };
  }

  const today = todayInZone(settings.timeZone);
  const guard = validateDecision(entry, record, decision, today);
  const rationaleCheck = assertRationale(rationale, override);
  if ((!guard.allowed || !rationaleCheck.ok) && !(override && rationaleCheck.ok && rationale)) {
    return {
      ok: false,
      code: 'BLOCKED',
      message: 'The decision was refused so that the record stays defensible.',
      problems: guard.problems,
      rationale: rationaleCheck.ok ? null : rationaleCheck.message,
      disposition: guard.disposition,
    };
  }

  const now = new Date().toISOString();
  const overridden = !guard.allowed && Boolean(override);
  let chain = appendEntry(await getAudit(issueKey), {
    actor,
    action: `decision:${decision}`,
    details: {
      code: entry.code,
      rationale: rationale || null,
      overridden,
      blockedReasons: overridden ? guard.problems.map((p) => p.code) : [],
      dueDate: guard.disposition.dueDate,
      state: guard.disposition.state,
    },
  });

  const updated = {
    ...record,
    issueKey,
    decided: {
      decision,
      rationale: rationale || null,
      at: now,
      by: actor,
      overridden,
      dueDate: guard.disposition.dueDate,
      seriesCode: entry.code,
    },
    updatedAt: now,
    updatedBy: actor,
  };
  if (decision === 'destroy' || decision === 'transfer') {
    updated.disposedAt = now;
  }

  const file = buildRecordFile({
    issueKey,
    summary: record.summary,
    record: updated,
    entry,
    audit: chain,
    scheduleMeta: scheduleMeta(schedule),
  });

  let comment = null;
  let commentError = null;
  if (!dryRun) {
    try {
      comment = await addDecisionComment(
        issueKey,
        buildDecisionComment({ recordFile: file, decision, rationale, actor, overridden }),
      );
      chain = appendEntry(chain, {
        actor,
        action: 'comment-written',
        details: { commentId: comment.id, as: comment.as },
      });
    } catch (error) {
      commentError = error.message;
      chain = appendEntry(chain, { actor, action: 'comment-failed', details: { error: error.message.slice(0, 200) } });
    }
  } else {
    chain = appendEntry(chain, { actor, action: 'comment-skipped', details: { reason: 'dry run' } });
  }

  await putRecord(issueKey, updated);
  await putAudit(issueKey, chain);
  await syncIndex(issueKey, updated, chain);

  return {
    ok: true,
    decision,
    overridden,
    disposedAt: updated.disposedAt || null,
    comment,
    commentError,
    file: buildRecordFile({
      issueKey,
      summary: record.summary,
      record: updated,
      entry,
      audit: chain,
      scheduleMeta: scheduleMeta(schedule),
    }),
    settings,
  };
}

export async function hold({ issueKey, reason, reviewOn, actor = 'unknown' }) {
  if (!reason || String(reason).trim().length < 3) {
    return { ok: false, message: 'A legal hold needs a reason (the matter or instruction behind it).' };
  }
  const record = (await getRecord(issueKey)) || { issueKey };
  const now = new Date().toISOString();
  const updated = {
    ...record,
    issueKey,
    hold: {
      active: true,
      reason: String(reason).trim(),
      placedAt: now,
      placedBy: actor,
      reviewOn: toISODate(reviewOn) || null,
      history: [...(record.hold?.history || []), { active: true, at: now, by: actor, reason: String(reason).trim() }],
    },
    updatedAt: now,
    updatedBy: actor,
  };
  const chain = appendEntry(await getAudit(issueKey), {
    actor,
    action: 'legal-hold-placed',
    details: { reason: updated.hold.reason, reviewOn: updated.hold.reviewOn },
  });
  await putRecord(issueKey, updated);
  await putAudit(issueKey, chain);
  await syncIndex(issueKey, updated, chain);
  return { ok: true, hold: updated.hold, audit: { entries: chain.length, head: chainDigest(chain) } };
}

export async function releaseHold({ issueKey, reason, actor = 'unknown' }) {
  const record = await getRecord(issueKey);
  if (!record?.hold?.active) return { ok: false, message: `${issueKey} has no active legal hold.` };
  const now = new Date().toISOString();
  const updated = {
    ...record,
    hold: {
      ...record.hold,
      active: false,
      releasedAt: now,
      releasedBy: actor,
      releaseReason: String(reason || '').trim() || null,
      history: [
        ...(record.hold.history || []),
        { active: false, at: now, by: actor, reason: String(reason || '').trim() || null },
      ],
    },
    updatedAt: now,
    updatedBy: actor,
  };
  const chain = appendEntry(await getAudit(issueKey), {
    actor,
    action: 'legal-hold-released',
    details: { reason: updated.hold.releaseReason, placedAt: record.hold.placedAt },
  });
  await putRecord(issueKey, updated);
  await putAudit(issueKey, chain);
  await syncIndex(issueKey, updated, chain);
  return { ok: true, hold: updated.hold, audit: { entries: chain.length, head: chainDigest(chain) } };
}

export async function recordFileFor(issueKey) {
  const { file } = await review({ issueKey });
  return file;
}

export async function register({ projectKey, state, asOf } = {}) {
  const { index, settings, schedule } = await loadContext();
  const rows = await listIndexRows();
  const filtered = rows.filter((row) => !projectKey || row.projectKey === projectKey);

  const items = filtered.map((row) => {
    const entry = row.entryCode ? getEntry(row.entryCode, index) : null;
    return {
      issueKey: row.issueKey,
      summary: row.summary,
      entry,
      record: {
        closedOn: row.closedOn,
        hold: row.holdActive ? { active: true, reason: row.holdReason } : { active: false },
        decided: row.decision ? { decision: row.decision, at: row.decidedAt } : null,
      },
      auditCount: row.auditCount || 0,
      auditValid: row.auditValid !== false,
    };
  });

  const now = asOf ? new Date(`${asOf}T00:00:00Z`) : todayInZone(settings.timeZone);
  const summary = summarizeRegister(items, { now, dueSoonDays: settings.reviewWindowDays });
  const rowsOut = state ? summary.rows.filter((row) => row.state === state.toUpperCase()) : summary.rows;

  return {
    ...summary,
    rows: rowsOut,
    schedule: scheduleMeta(schedule),
    settings,
  };
}

export async function explain(code) {
  const { index, schedule } = await loadContext();
  const entry = getEntry(code, index);
  if (!entry) {
    const suggestions = searchSchedule(code, index).map((hit) => hit.entry.code);
    return { found: false, code, suggestions, schedule: scheduleMeta(schedule) };
  }
  return { found: true, entry, schedule: scheduleMeta(schedule) };
}

export async function importSchedule(candidate, actor = 'unknown') {
  const verdict = validateSchedule(candidate);
  if (!verdict.ok) return { ok: false, problems: verdict.problems };
  const stored = { ...candidate, importedAt: new Date().toISOString(), importedBy: actor };
  await putScheduleOverride(stored);
  return { ok: true, entries: candidate.entries.length, scheduleId: candidate.scheduleId || 'custom' };
}

export async function saveSettings(partial, actor = 'unknown') {
  const settings = await putSettings({ ...partial, updatedAt: new Date().toISOString(), updatedBy: actor });
  return settings;
}

export async function bundleState() {
  const { settings, schedule } = await loadContext();
  return { settings, schedule: scheduleMeta(schedule), usingCustomSchedule: Boolean(await getScheduleOverride()) };
}

export { STATES, renderRecordFileText, verifyChain };
