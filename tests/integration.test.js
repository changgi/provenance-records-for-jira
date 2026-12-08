import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { storage, seedIssue, clearIssues, getComments } from './mocks/forge-api/index.js';
import {
  classifyRecord,
  dispositionReview,
  recordDispositionDecision,
  placeLegalHold,
  releaseLegalHold,
  getRecordFile,
  recordsComplianceRegister,
  explainRetentionRule,
  searchRetentionSchedule,
} from '../src/tools/index.js';
import { verifyChain } from '../src/core/audit.js';

const CTX = { accountId: 'acct-1', cloudId: 'cloud-1' };

function seed(key, overrides = {}) {
  seedIssue({
    key,
    fields: {
      summary: 'Grant application scoring and award decision for round 3',
      description: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Panel notes, eligibility checks and the award decision for the regional arts grant round.' }],
          },
        ],
      },
      created: '2021-05-01T09:00:00.000Z',
      resolutiondate: '2021-06-30T09:00:00.000Z',
      updated: '2021-07-01T09:00:00.000Z',
      status: { name: 'Done' },
      project: { key: 'GOV', name: 'Government services' },
      issuetype: { name: 'Task' },
      labels: [],
      ...overrides,
    },
  });
}

beforeEach(() => {
  storage.clear();
  clearIssues();
  getComments().length = 0;
});

test('end to end: classify, review, decide, comment and audit on a Jira issue', async () => {

  seed('GOV-101');

  const classification = await classifyRecord({ issueKey: 'GOV-101', summarise: true }, CTX);
  assert.match(classification, /GRV-01/);
  assert.match(classification, /Saved on the issue/);

  const review = await dispositionReview({ issueKey: 'GOV-101' }, CTX);
  assert.match(review, /GRV-01/);
  assert.match(review, /2028-06-30/);
  assert.match(review, /State: Active/);

  const hold = await placeLegalHold({ issueKey: 'GOV-101', reason: 'Litigation 2026-118 served 2026-12-01' }, CTX);
  assert.match(hold, /Legal hold placed/);

  const blocked = await recordDispositionDecision({ issueKey: 'GOV-101', decision: 'destroy', rationale: 'Storage costs' }, CTX);
  assert.match(blocked, /^Refused/);
  assert.match(blocked, /LEGAL_HOLD/);

  const heldReview = await dispositionReview({ issueKey: 'GOV-101' }, CTX);
  assert.match(heldReview, /State: On hold/);

  const release = await releaseLegalHold({ issueKey: 'GOV-101', reason: 'Matter settled' }, CTX);
  assert.match(release, /released/);

  const decision = await recordDispositionDecision(
    { issueKey: 'GOV-101', decision: 'transfer', rationale: 'Scheduled transfer at 7 years; no objection from the business owner.' },
    CTX,
  );
  assert.match(decision, /Recorded TRANSFER/);
  assert.match(decision, /Comment written on the issue/);
  assert.equal(getComments().length, 1, 'exactly one comment is written on the issue');
  assert.match(JSON.stringify(getComments()[0].body), /GRV-01/);

  const file = await getRecordFile({ issueKey: 'GOV-101' }, CTX);
  assert.match(file, /verified/);

  const afterDecision = await dispositionReview({ issueKey: 'GOV-101' }, CTX);
  assert.match(afterDecision, /State: Disposed/, 'a transferred record leaves the due queue');

  const registerAfter = await recordsComplianceRegister({}, CTX);
  assert.match(registerAfter, /disposed 1/, 'the register counts the disposed record through its index row');

  const chain = await storage.get('aud#GOV-101');
  assert.equal(verifyChain(chain).valid, true);
  assert.equal(chain.length, 5, 'classify, hold, release, decision and comment are all recorded');
  assert.deepEqual(
    chain.map((entry) => entry.action),
    ['classify', 'legal-hold-placed', 'legal-hold-released', 'decision:transfer', 'comment-written'],
  );

  // Tampering with the stored trail is detected rather than trusted.
  const tampered = chain.map((entry) => ({ ...entry }));
  tampered[3].details.rationale = 'quietly rewritten';
  assert.equal(verifyChain(tampered).valid, false);
});

test('a destroy decision that the schedule forbids needs an override and a rationale', async () => {

  seed('GOV-202', {
    summary: 'Vendor contract renewal and tender evaluation for the grants portal',
    description: { type: 'doc', content: [] },
    resolutiondate: '2014-02-01T00:00:00.000Z',
  });
  await classifyRecord({ issueKey: 'GOV-202', summarise: true }, CTX);

  const refused = await recordDispositionDecision(
    { issueKey: 'GOV-202', decision: 'destroy', rationale: 'Nobody is asking for it' },
    CTX,
  );
  assert.match(refused, /SCHEDULE_CONFLICT/);
  assert.equal(getComments().length, 0, 'a refused decision writes no comment');

  const tooShort = await recordDispositionDecision(
    { issueKey: 'GOV-202', decision: 'destroy', rationale: 'ok', override: true },
    CTX,
  );
  assert.match(tooShort, /Refused/);

  const overridden = await recordDispositionDecision(
    {
      issueKey: 'GOV-202',
      decision: 'destroy',
      override: true,
      rationale: 'Records authority approved destruction under disposal authority DA-2027-14 after the contract dispute closed.',
    },
    CTX,
  );
  assert.match(overridden, /override of the schedule/);
  assert.equal(getComments().length, 1);
  const chain = await storage.get('aud#GOV-202');
  const decisionEntry = chain.find((entry) => entry.action === 'decision:destroy');
  assert.equal(decisionEntry.details.overridden, true);
});

test('unclassified text is never given a retention period', async () => {
  seed('GOV-303', { summary: 'Badge artwork for the offsite', description: { type: 'doc', content: [] } });

  const result = await classifyRecord({ issueKey: 'GOV-303', summarise: true }, CTX);
  assert.match(result, /stays UNCLASSIFIED/);
  const review = await dispositionReview({ issueKey: 'GOV-303' }, CTX);
  assert.match(review, /State: Unclassified/);
  const decision = await recordDispositionDecision({ issueKey: 'GOV-303', decision: 'destroy', rationale: 'noise' }, CTX);
  assert.match(decision, /NOT_CLASSIFIED|no record series/);
});

test('register and rule explanation read from the same store', async () => {

  seed('GOV-401', { resolutiondate: '2015-01-01T00:00:00.000Z' });
  seed('GOV-402', { summary: 'Board minutes and papers for the December meeting', description: { type: 'doc', content: [] } });
  seed('GOV-403', { summary: 'Badge artwork', description: { type: 'doc', content: [] } });

  await classifyRecord({ issueKey: 'GOV-401', summarise: true }, CTX);
  await classifyRecord({ issueKey: 'GOV-402', summarise: true }, CTX);
  await classifyRecord({ issueKey: 'GOV-403', summarise: true }, CTX);

  const register = await recordsComplianceRegister({}, CTX);
  assert.match(register, /Records 3/);
  assert.match(register, /Due now 1/);

  const filtered = await recordsComplianceRegister({ state: 'UNCLASSIFIED' }, CTX);
  assert.match(filtered, /GOV-403|No records match/);

  const rule = await explainRetentionRule({ code: 'GRV-01' }, CTX);
  assert.match(rule, /7 years from closure/);

  const missing = await explainRetentionRule({ code: 'ZZ-99' }, CTX);
  assert.match(missing, /No series/);

  const search = await searchRetentionSchedule({ query: 'purchase order invoice' }, CTX);
  assert.match(search, /FIN-02/);
});
