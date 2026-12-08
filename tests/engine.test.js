import test from 'node:test';
import assert from 'node:assert/strict';

import { sha256Hex } from '../src/core/sha256.js';
import { parsePeriod, addPeriod, daysBetween } from '../src/core/periods.js';
import { classifyText, getEntry, loadSchedule, searchSchedule, validateSchedule, bundledSchedule } from '../src/core/classify.js';
import { computeDisposition, validateDecision, STATES } from '../src/core/disposition.js';
import { appendEntry, verifyChain, GENESIS_HASH } from '../src/core/audit.js';
import { summarizeRegister } from '../src/core/register.js';
import { buildRecordFile, renderRecordFileText, buildDecisionComment } from '../src/core/recordFile.js';

const index = loadSchedule(bundledSchedule);
const NOW = new Date('2026-12-09T00:00:00Z');

test('sha256 matches the FIPS test vector', () => {
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('retention periods parse and add without drifting a day', () => {
  const five = parsePeriod('5 years');
  assert.equal(five.years, 5);
  assert.equal(addPeriod('2021-02-28', five), '2026-02-28');
  // Anniversary arithmetic clamps to the end of the target month: 29 Feb + 1 year.
  assert.equal(addPeriod('2024-02-29', parsePeriod('1 year')), '2025-02-28');
  assert.equal(addPeriod('2026-01-31', parsePeriod('1 month')), '2026-02-28');
  assert.equal(parsePeriod('permanent').permanent, true);
  assert.equal(daysBetween('2026-01-01', '2026-03-02'), 60);
});

test('classification finds the right series with explainable evidence', () => {
  const cases = [
    ['Vendor contract renewal for the grants portal; tender evaluation complete, statement of work attached', 'FIN-01'],
    ['Staff training course attendance for records handling', 'HRM-04'],
    ['Board minutes and papers for the December meeting', 'LEG-02'],
    ['Cyber security incident: breach of the customer portal, containment notes', 'SEC-01'],
    ['Grant application scoring and award decision for round 3', 'GRV-01'],
    ['Workplace grievance investigation notes', 'HRM-03'],
  ];
  for (const [text, expected] of cases) {
    const result = classifyText(text, index);
    assert.equal(result.status, 'CLASSIFIED', `${text} → ${result.explanation}`);
    assert.equal(result.best.code, expected, `${text} → got ${result.best.code} (${result.explanation})`);
    assert.ok(result.best.matched.length >= 2, 'evidence terms are reported');
  }
});

test('classification refuses to guess on thin evidence', () => {
  const weak = classifyText('Badge design for the offsite', index);
  assert.equal(weak.status, 'UNCLASSIFIED');
  assert.equal(weak.candidates.length, 0);

  const thin = classifyText('grant', index);
  assert.equal(thin.status, 'UNCLASSIFIED');
  assert.ok(thin.candidates.length >= 1, 'candidates are still offered for a human to pick');
});

test('disposition arithmetic covers active, due soon, due and permanent', () => {
  const entry = getEntry('FIN-01', index); // 10 years after expiry
  assert.equal(computeDisposition(entry, {}, { now: NOW }).state, STATES.AWAITING_ANCHOR);

  const active = computeDisposition(entry, { closedOn: '2020-01-01' }, { now: NOW });
  assert.equal(active.dueDate, '2030-01-01');
  assert.equal(active.state, STATES.ACTIVE);

  const soon = computeDisposition(entry, { closedOn: '2017-01-15' }, { now: NOW });
  assert.equal(soon.state, STATES.DUE_SOON);

  const due = computeDisposition(entry, { closedOn: '2016-10-10' }, { now: NOW });
  assert.equal(due.state, STATES.DUE);
  assert.equal(due.overdueDays, 60);

  const permanent = computeDisposition(getEntry('RIM-01', index), { closedOn: '2015-01-01' }, { now: NOW });
  assert.equal(permanent.state, STATES.PERMANENT);
  assert.equal(permanent.dueDate, null);
});

test('a recorded disposal becomes DISPOSED and leaves the due queue', () => {
  const entry = getEntry('FIN-02', index);
  const disposed = computeDisposition(
    entry,
    { closedOn: '2010-01-01', decided: { decision: 'destroy', at: '2026-12-01T00:00:00.000Z' } },
    { now: NOW },
  );
  assert.equal(disposed.state, STATES.DISPOSED);
  assert.equal(disposed.dueDate, null);
  assert.match(disposed.reason, /Destruction recorded/);
});

test('a legal hold suspends disposition regardless of the clock', () => {
  const entry = getEntry('FIN-02', index);
  const result = computeDisposition(
    entry,
    { closedOn: '2010-01-01', hold: { active: true, reason: 'litigation hold 2026-118' } },
    { now: NOW },
  );
  assert.equal(result.state, STATES.ON_HOLD);
  assert.equal(result.blockedByHold, true);
  assert.match(result.reason, /legal hold/i);
});

test('decision guardrails block hold destruction and schedule conflicts', () => {
  const transferEntry = getEntry('FIN-01', index);
  const destroyUnderHold = validateDecision(transferEntry, { closedOn: '2010-01-01', hold: { active: true } }, 'destroy', NOW);
  assert.equal(destroyUnderHold.allowed, false);
  assert.ok(destroyUnderHold.problems.some((p) => p.code === 'LEGAL_HOLD'));

  const conflict = validateDecision(transferEntry, { closedOn: '2010-01-01' }, 'destroy', NOW);
  assert.ok(conflict.problems.some((p) => p.code === 'SCHEDULE_CONFLICT'));

  const compliant = validateDecision(transferEntry, { closedOn: '2010-01-01' }, 'transfer', NOW);
  assert.equal(compliant.allowed, true);
});

test('audit chain verifies and detects tampering', () => {
  let chain = [];
  chain = appendEntry(chain, { actor: 'u1', action: 'classify', details: { code: 'FIN-01' }, at: '2026-12-01T00:00:00.000Z' });
  chain = appendEntry(chain, { actor: 'u1', action: 'hold', details: { reason: 'litigation' }, at: '2026-12-02T00:00:00.000Z' });
  chain = appendEntry(chain, { actor: 'u2', action: 'release-hold', details: {}, at: '2026-12-03T00:00:00.000Z' });
  assert.equal(chain[0].prevHash, GENESIS_HASH);
  assert.equal(verifyChain(chain).valid, true);

  const tampered = chain.map((entry) => ({ ...entry }));
  tampered[1].details = { reason: 'nothing to see here' };
  const verdict = verifyChain(tampered);
  assert.equal(verdict.valid, false);
  assert.equal(verdict.brokenAt, 2);
});

test('record file ties series, disposition, hold and audit together', () => {
  const entry = getEntry('GRV-01', index);
  const chain = appendEntry([], { actor: 'u1', action: 'classify', details: { code: 'GRV-01' }, at: '2026-01-05T00:00:00.000Z' });
  const file = buildRecordFile({
    issueKey: 'GOV-142',
    summary: 'Grant round 3 assessment',
    record: { closedOn: '2021-06-30', classification: { status: 'CLASSIFIED', code: 'GRV-01', confidence: 0.78 } },
    entry,
    audit: chain,
    now: NOW,
    scheduleMeta: bundledSchedule,
  });
  assert.equal(file.disposition.dueDate, '2028-06-30');
  assert.equal(file.audit.chainValid, true);
  assert.equal(file.series.citations.length, 1);
  const text = renderRecordFileText(file);
  assert.match(text, /GRV-01/);
  const comment = buildDecisionComment({ recordFile: file, decision: 'transfer', rationale: 'Scheduled transfer', actor: 'u1' });
  assert.equal(comment.type, 'doc');
});

test('register summarises coverage, urgency and holds', () => {
  const rows = [
    { issueKey: 'A-1', entry: getEntry('FIN-01', index), record: { closedOn: '2015-01-01' }, auditCount: 2 },
    { issueKey: 'A-2', entry: getEntry('RIM-02', index), record: { closedOn: '2024-01-01' }, auditCount: 1 },
    { issueKey: 'A-3', entry: getEntry('HRM-03', index), record: { closedOn: '2010-01-01', hold: { active: true, reason: 'case' } }, auditCount: 4 },
    { issueKey: 'A-4', entry: null, record: {}, auditCount: 0 },
  ];
  const summary = summarizeRegister(rows, { now: NOW });
  assert.equal(summary.totals.records, 4);
  assert.equal(summary.totals.unclassified, 1);
  assert.equal(summary.totals.coveragePct, 75);
  assert.equal(summary.totals.due, 1);
  assert.equal(summary.totals.onHold, 1);
  assert.equal(summary.attention[0].issueKey, 'A-1', 'the overdue record comes first');
});

test('schedule import validation rejects unusable data', () => {
  assert.equal(validateSchedule({ entries: [{ code: 'X-1', function: 'F', series: 'S', retention: { period: '2 years' }, disposition: 'destroy', keywords: [], basis: [] }] }).ok, true);
  const bad = validateSchedule({ entries: [{ code: 'X-1', series: 'S', disposition: 'shred', retention: {} }] });
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.length >= 3);
});

test('search returns relevant series for a free-text query', () => {
  const results = searchSchedule('purchase order invoice payment', index);
  assert.ok(results.length >= 1);
  assert.equal(results[0].entry.code, 'FIN-02');
});
