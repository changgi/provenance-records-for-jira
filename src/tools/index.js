/**
 * Tool handlers.
 *
 * Every handler is bound to one Forge `action` module, which is in turn listed
 * in the `rovo:mcp` module. That single connection is what turns the same code
 * into nine MCP tools for Rovo Studio agents and any MCP-compatible client, and
 * the same nine actions for other Rovo agents to invoke.
 *
 * Each handler returns text (with a compact JSON block for agents that parse),
 * because that is what reaches the calling agent as the tool result.
 */
import {
  classify,
  review,
  decide,
  hold,
  releaseHold,
  recordFileFor,
  register,
  explain,
  loadContext,
} from '../service/records.js';
import { searchSchedule } from '../core/classify.js';
import { renderRecordFileText } from '../core/recordFile.js';

function inputs(payload) {
  if (!payload) return {};
  const base = payload.inputs && typeof payload.inputs === 'object' ? payload.inputs : payload;
  const out = { ...base };
  delete out.context;
  delete out.inputs;
  return out;
}

function readValue(payload, name) {
  const raw = inputs(payload)[name];
  if (raw && typeof raw === 'object' && 'value' in raw) return raw.value;
  return raw;
}

function isTruthy(value) {
  return value === true || value === 'true' || value === 'yes' || value === 1;
}

function issueKeyOf(payload, context) {
  const direct = readValue(payload, 'issueKey') || readValue(payload, 'issue') || readValue(payload, 'issueIdOrKey');
  if (direct) return String(direct).trim().toUpperCase();
  const fromPayload = payload?.context?.issueKey || payload?.context?.extension?.issue?.key;
  const fromContext = context?.extension?.issue?.key;
  return fromPayload || fromContext || null;
}

function actorOf(context, payload) {
  return context?.accountId || payload?.context?.accountId || 'unknown';
}

function toolResult(text, data) {
  const payload = data === undefined ? '' : `\n\nJSON\n${JSON.stringify(data)}`;
  return `${text}${payload}`;
}

function refuse(message, data = {}) {
  return toolResult(`Refused: ${message}`, { ok: false, message, ...data });
}

export async function searchRetentionSchedule(payload, context) {
  const query = readValue(payload, 'query');
  const limit = Number(readValue(payload, 'limit') || 5);
  const { index, schedule } = await loadContext();
  const hits = searchSchedule(query, index, { limit });

  if (!hits.length) {
    return toolResult(`No series matched "${query}". Try a broader term such as contract, grant, incident or grievance.`, {
      ok: true,
      count: 0,
      schedule: schedule.scheduleId,
    });
  }

  const lines = hits.map(
    (hit) =>
      `• ${hit.entry.code} — ${hit.entry.series} (${hit.entry.function})\n  Retain ${hit.entry.retention.period} from ${hit.entry.retention.trigger}; disposition: ${hit.entry.disposition}\n  Basis: ${(hit.entry.basis || []).map((b) => b.ref || b).join('; ')}`,
  );
  return toolResult(`Retention schedule matches for "${query}" (${hits.length}):\n${lines.join('\n')}`, {
    ok: true,
    count: hits.length,
    results: hits.map((hit) => ({
      code: hit.entry.code,
      series: hit.entry.series,
      function: hit.entry.function,
      retention: hit.entry.retention,
      disposition: hit.entry.disposition,
      basis: (hit.entry.basis || []).map((b) => b.ref || b),
    })),
    schedule: schedule.scheduleId,
  });
}

export async function classifyRecord(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  const text = readValue(payload, 'text');
  const save = isTruthy(readValue(payload, 'summarise')) || isTruthy(readValue(payload, 'save'));
  if (!issueKey && !text) return refuse('give me a Jira issue key or some text to classify.');

  const { result, source, saved, schedule } = await classify({
    issueKey,
    text,
    save,
    actor: actorOf(context, payload),
  });

  const candidates = result.candidates
    .map((c) => `  · ${c.code} ${c.series} — ${Math.round(c.confidence * 100)}% (${c.matched.join(', ') || 'no terms'})`)
    .join('\n');

  const headline =
    result.status === 'CLASSIFIED'
      ? `Classified ${issueKey || 'text'} as ${result.best.code} ${result.best.series} (${Math.round(result.confidence * 100)}% confidence).\nRetain ${result.best.retention.period} from ${result.best.retention.trigger}; disposition: ${result.best.disposition}.`
      : `No confident match for ${issueKey || 'this text'}, so it stays UNCLASSIFIED for a person to decide.`;

  return toolResult(
    `${headline}\nEvidence: ${result.matchedTerms.join(', ') || 'none'}\n${result.explanation}\nCandidates:\n${candidates || '  (none)'}\n${saved ? 'Saved on the issue.' : issueKey ? 'Not saved (pass summarise=true to save).' : ''}`.trim(),
    {
      ok: true,
      status: result.status,
      issueKey: issueKey || null,
      issue: source.summary ? { key: source.key, summary: source.summary } : null,
      best: result.best ? { code: result.best.code, series: result.best.series, confidence: result.confidence } : null,
      candidates: result.candidates.map((c) => ({ code: c.code, series: c.series, confidence: c.confidence, matched: c.matched })),
      saved,
      schedule: schedule || null,
    },
  );
}

export async function dispositionReview(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  if (!issueKey) return refuse('a Jira issue key is needed to review a disposition.');
  const asOf = readValue(payload, 'asOf');
  const { file } = await review({ issueKey, asOf });
  return toolResult(renderRecordFileText(file), {
    ok: true,
    issueKey,
    state: file.disposition.state,
    dueDate: file.disposition.dueDate,
    daysRemaining: file.disposition.daysRemaining,
    seriesCode: file.series?.code || null,
    hold: file.hold,
    audit: file.audit,
  });
}

export async function recordDispositionDecision(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  const decision = String(readValue(payload, 'decision') || '').trim().toLowerCase();
  if (!issueKey) return refuse('a Jira issue key is needed.');
  if (!decision) return refuse('say which decision to record: transfer, destroy, review or retain.');

  const result = await decide({
    issueKey,
    decision,
    rationale: readValue(payload, 'rationale'),
    override: isTruthy(readValue(payload, 'override')),
    actor: actorOf(context, payload),
  });

  if (!result.ok) {
    const problems = (result.problems || []).map((p) => `• ${p.code}: ${p.message}`).join('\n');
    return refuse(result.message, { code: result.code, problems: result.problems, state: result.disposition?.state });
  }

  const file = result.file;
  const text = [
    `Recorded ${result.decision.toUpperCase()} on ${issueKey}${result.overridden ? ' (override of the schedule)' : ''}.`,
    `Series: ${file.series ? `${file.series.code} ${file.series.name}` : 'n/a'} · due ${file.disposition.dueDate || 'n/a'}`,
    result.comment ? `Comment written on the issue (comment ${result.comment.id}, as ${result.comment.as}).` : `Comment not written: ${result.commentError || 'dry run'}.`,
    `Audit chain: ${file.audit.entries} entries, head ${file.audit.head.slice(0, 16)}…, ${file.audit.chainValid ? 'verified' : 'BROKEN'}.`,
  ].join('\n');

  return toolResult(text, {
    ok: true,
    issueKey,
    decision: result.decision,
    overridden: result.overridden,
    disposedAt: result.disposedAt,
    comment: result.comment,
    audit: file.audit,
  });
}

export async function placeLegalHold(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  const reason = readValue(payload, 'reason');
  if (!issueKey) return refuse('a Jira issue key is needed.');
  const result = await hold({ issueKey, reason, reviewOn: readValue(payload, 'reviewOn'), actor: actorOf(context, payload) });
  if (!result.ok) return refuse(result.message);
  return toolResult(
    `Legal hold placed on ${issueKey}: ${result.hold.reason}${result.hold.reviewOn ? ` (review on ${result.hold.reviewOn})` : ''}.\nDisposition is suspended until the hold is released. Audit head ${result.audit.head.slice(0, 16)}…`,
    { ok: true, issueKey, hold: result.hold, audit: result.audit },
  );
}

export async function releaseLegalHold(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  if (!issueKey) return refuse('a Jira issue key is needed.');
  const result = await releaseHold({ issueKey, reason: readValue(payload, 'reason'), actor: actorOf(context, payload) });
  if (!result.ok) return refuse(result.message);
  return toolResult(`Legal hold released on ${issueKey}. Disposition rules apply again from today.`, {
    ok: true,
    issueKey,
    hold: result.hold,
    audit: result.audit,
  });
}

export async function getRecordFile(payload, context) {
  const issueKey = issueKeyOf(payload, context);
  if (!issueKey) return refuse('a Jira issue key is needed.');
  const file = await recordFileFor(issueKey);
  const text = [
    renderRecordFileText(file),
    '',
    'Audit chain (most recent first):',
    ...[...file.audit.recent].reverse().map((entry) => `  #${entry.seq} ${entry.at} ${entry.actor} ${entry.action} ${entry.hash.slice(0, 12)}…`),
  ].join('\n');
  return toolResult(text, { ok: true, file });
}

export async function recordsComplianceRegister(payload, context) {
  const projectKey = readValue(payload, 'projectKey');
  const state = readValue(payload, 'state');
  const summary = await register({ projectKey, state });

  if (!summary.totals.records) {
    return toolResult('The register is empty: no issue has been classified yet. Classify an issue first.', {
      ok: true,
      totals: summary.totals,
    });
  }

  const t = summary.totals;
  const lines = [
    `Records register${projectKey ? ` for ${projectKey}` : ''} as of ${summary.asOf} (${summary.settings.timeZone})`,
    `Records ${t.records} · classified ${t.classified} (${t.coveragePct}%) · unclassified ${t.unclassified}`,
    `Due now ${t.due} · due within ${summary.settings.reviewWindowDays} days ${t.dueSoon} · on hold ${t.onHold} · permanent ${t.permanent} · disposed ${t.disposed} · needs a date ${t.awaitingAnchor}`,
  ];
  if (state) {
    lines.push('', `${state.toUpperCase()} records (${summary.rows.length}):`);
    if (summary.rows.length === 0) lines.push('  (none)');
    for (const row of summary.rows.slice(0, 20)) {
      lines.push(`  ${row.issueKey} — ${row.series || 'unclassified'}${row.dueDate ? ` · due ${row.dueDate}` : ''}`);
    }
  }

  if (summary.attention.length) {
    lines.push('', 'Needs attention first:');
    for (const row of summary.attention) {
      lines.push(
        `  ${row.issueKey} — ${row.stateLabel}${row.dueDate ? ` ${row.dueDate}` : ''} — ${row.series || 'unclassified'}${row.hold ? ' (HOLD)' : ''}`,
      );
    }
  }
  lines.push('', 'By function:');
  for (const bucket of summary.byFunction.slice(0, 8)) {
    lines.push(`  ${bucket.function}: ${bucket.total} record(s), ${bucket.due} due, ${bucket.hold} on hold`);
  }

  return toolResult(lines.join('\n'), {
    ok: true,
    totals: t,
    attention: summary.attention.map((row) => ({ issueKey: row.issueKey, state: row.state, dueDate: row.dueDate })),
    byFunction: summary.byFunction,
    schedule: summary.schedule,
  });
}

export async function explainRetentionRule(payload) {
  const code = readValue(payload, 'code') || readValue(payload, 'seriesCode');
  if (!code) return refuse('give me a series code such as FIN-01.');
  const result = await explain(code);
  if (!result.found) {
    return toolResult(
      `No series "${code}" in the current schedule.${result.suggestions.length ? ` Did you mean ${result.suggestions.join(', ')}?` : ''}`,
      { ok: false, code, suggestions: result.suggestions },
    );
  }
  const entry = result.entry;
  const text = [
    `${entry.code} — ${entry.series}`,
    `Function: ${entry.function}`,
    `Scope: ${entry.scope || 'n/a'}`,
    `Retention: ${entry.retention.period} from ${entry.retention.trigger}`,
    `Disposition: ${entry.disposition} (${entry.sensitivity || 'unspecified'} sensitivity)`,
    `Basis: ${(entry.basis || []).map((b) => b.ref || b).join('; ')}`,
    `Schedule: ${result.schedule.scheduleId} v${result.schedule.version} (${result.schedule.jurisdiction})`,
  ].join('\n');
  return toolResult(text, { ok: true, entry, schedule: result.schedule });
}
