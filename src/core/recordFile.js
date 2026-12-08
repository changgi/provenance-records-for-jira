import { computeDisposition, STATES, STATE_LABELS } from './disposition.js';
import { verifyChain, chainDigest } from './audit.js';

/**
 * Assembles the "record file": the single object the panel, the register, the
 * MCP tools and the audit export all read from, so that the UI, an agent and an
 * auditor can never be looking at a different story.
 */
export function buildRecordFile({ issueKey, summary, record = {}, entry, audit = [], now = new Date(), scheduleMeta }) {
  const disposition = computeDisposition(entry, record, { now, reviewWindowDays: record.reviewWindowDays });
  const chain = verifyChain(audit);
  return {
    issue: { key: issueKey, summary: summary || record.summary || null },
    series: entry
      ? {
          code: entry.code,
          name: entry.series,
          function: entry.function,
          scope: entry.scope,
          sensitivity: entry.sensitivity,
          disposition: entry.disposition,
          retention: entry.retention,
          citations: (entry.basis || []).map((b) => (typeof b === 'string' ? { ref: b } : b)),
        }
      : null,
    classification: record.classification || null,
    hold: record.hold || { active: false },
    disposition,
    audit: {
      entries: audit.length,
      head: chainDigest(audit),
      chainValid: chain.valid,
      brokenAt: chain.brokenAt || null,
      recent: audit.slice(-5).map((e) => ({ seq: e.seq, at: e.at, actor: e.actor, action: e.action, hash: e.hash })),
    },
    schedule: scheduleMeta ? { id: scheduleMeta.scheduleId, version: scheduleMeta.version, jurisdiction: scheduleMeta.jurisdiction } : undefined,
    asOf: disposition.asOf,
  };
}

export function recordState(recordFile) {
  return recordFile?.disposition?.state || STATES.UNCLASSIFIED;
}

export function stateLabel(state) {
  return STATE_LABELS[state] || state;
}

function adfText(text) {
  return { type: 'text', text: String(text) };
}

/** ADF document for the Jira comment a decision leaves behind. */
export function buildDecisionComment({ recordFile, decision, rationale, actor, overridden }) {
  const d = recordFile.disposition;
  const lines = [
    `Recorded disposition decision: ${decision.toUpperCase()}`,
    '',
    `Record series: ${recordFile.series ? `${recordFile.series.name} (${recordFile.series.code})` : 'unclassified'}`,
    `Retention: ${d.retentionLabel || 'n/a'} from ${d.triggerLabel || 'n/a'}${d.dueDate ? ` · due ${d.dueDate}` : ''}`,
    `State at decision time: ${stateLabel(d.state)}${d.overdueDays ? ` (${d.overdueDays} days overdue)` : ''}`,
    `Basis: ${(recordFile.series?.citations || []).map((c) => c.ref).join('; ') || 'n/a'}`,
    `Rationale: ${rationale || 'none recorded'}`,
    overridden ? 'Override: yes — the schedule recommended a different disposition.' : '',
    `Audit chain: ${recordFile.audit.entries} entries · head ${recordFile.audit.head.slice(0, 16)}… · ${recordFile.audit.chainValid ? 'verified' : 'BROKEN'}`,
    `Recorded by: ${actor || 'unknown'}`,
  ].filter(Boolean);

  const content = [];
  lines.forEach((line, i) => {
    if (i > 0) content.push({ type: 'hardBreak' });
    content.push(adfText(line));
  });

  return {
    type: 'doc',
    version: 1,
    content: [
      { type: 'paragraph', content },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Recorded by Provenance for Jira. ', marks: [{ type: 'em' }] },
          { type: 'text', text: 'The audit chain can be verified with the get-record-file tool.', marks: [{ type: 'em' }] },
        ],
      },
    ],
  };
}

/** Plain-text rendering used in MCP tool results and the local preview. */
export function renderRecordFileText(recordFile) {
  const d = recordFile.disposition;
  const lines = [
    `Issue ${recordFile.issue.key}${recordFile.issue.summary ? ` — ${recordFile.issue.summary}` : ''}`,
    `Series: ${recordFile.series ? `${recordFile.series.name} (${recordFile.series.code}, ${recordFile.series.function})` : 'unclassified'}`,
    `Retention: ${d.retentionLabel || 'n/a'} from ${d.triggerLabel || 'n/a'}${d.dueDate ? ` · due ${d.dueDate}` : ''}`,
    `State: ${stateLabel(d.state)} — ${d.reason}`,
    `Next step: ${d.nextStep}`,
    `Basis: ${(recordFile.series?.citations || []).map((c) => c.ref).join('; ') || 'n/a'}`,
    `Hold: ${recordFile.hold?.active ? `active (${recordFile.hold.reason || 'no reason recorded'})` : 'none'}`,
    `Audit: ${recordFile.audit.entries} entries, head ${recordFile.audit.head.slice(0, 12)}…, chain ${recordFile.audit.chainValid ? 'verified' : 'BROKEN'}`,
  ];
  return lines.join('\n');
}
