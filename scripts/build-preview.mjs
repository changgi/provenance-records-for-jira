#!/usr/bin/env node
/**
 * Builds preview/provenance-preview.html — a single self-contained page that
 * shows what the app does, using values computed by the real engine at build
 * time (not hand-written mock-ups). Open it by double-clicking; it needs no
 * server and no network.
 *
 * It is a preview, not a screenshot of Jira: the deployed app renders the same
 * data through UI Kit inside the issue panel and the global register page.
 *
 * Usage: node tests/setup-mocks.mjs && node scripts/build-preview.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { storage, seedIssue, clearIssues, getComments } from '../tests/mocks/forge-api/index.js';
import { classify, review, decide, hold, releaseHold, register, bundleState } from '../src/service/records.js';
import { renderRecordFileText } from '../src/core/recordFile.js';
import {
  dispositionReview,
  classifyRecord,
  recordsComplianceRegister,
  getRecordFile,
} from '../src/tools/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const CTX = { accountId: 'acct-records-officer' };

const ISSUES = [
  {
    key: 'GOV-142',
    summary: 'Grant application scoring and award decision — round 3',
    description: 'Panel notes, eligibility checks and the award decision for the regional arts grant round.',
    created: '2021-05-01T09:00:00.000Z',
    resolutiondate: '2021-06-30T09:00:00.000Z',
  },
  {
    key: 'GOV-207',
    summary: 'Vendor contract renewal and tender evaluation for the grants portal',
    description: 'Tender documentation, evaluation report, executed contract and two variations for the supplier.',
    created: '2014-11-03T09:00:00.000Z',
    resolutiondate: '2015-03-12T09:00:00.000Z',
  },
  {
    key: 'GOV-233',
    summary: 'Cyber security incident: breach of the customer portal',
    description: 'Detection, containment and remediation notes for the security incident, with the vulnerability report.',
    created: '2026-11-01T09:00:00.000Z',
    resolutiondate: '2026-11-20T09:00:00.000Z',
  },
  {
    key: 'GOV-301',
    summary: 'Board minutes and papers — December meeting',
    description: 'Agenda, papers, minutes and resolutions of the governing board.',
    created: '2026-11-25T09:00:00.000Z',
    resolutiondate: '2026-12-02T09:00:00.000Z',
  },
  {
    key: 'GOV-318',
    summary: 'Workplace grievance investigation notes',
    description: 'Complaint, investigation notes and findings for a workplace grievance.',
    created: '2019-05-02T09:00:00.000Z',
    resolutiondate: '2019-08-01T09:00:00.000Z',
  },
  {
    key: 'GOV-360',
    summary: 'Purchase order and invoice for replacement laptops',
    description: 'Purchase order, invoice and goods receipt for the finance team laptops.',
    created: '2019-10-01T09:00:00.000Z',
    resolutiondate: '2019-11-30T09:00:00.000Z',
  },
  {
    key: 'GOV-355',
    summary: 'Badge artwork for the offsite',
    description: 'Design drafts for the team offsite badge.',
    created: '2026-11-28T09:00:00.000Z',
    resolutiondate: '2026-12-01T09:00:00.000Z',
  },
];

function seed(issue) {
  seedIssue({
    key: issue.key,
    fields: {
      summary: issue.summary,
      description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: issue.description }] }] },
      created: issue.created,
      updated: issue.resolutiondate,
      resolutiondate: issue.resolutiondate,
      status: { name: 'Done' },
      project: { key: 'GOV', name: 'Government services' },
      issuetype: { name: 'Task' },
      labels: [],
    },
  });
}

async function main() {
  storage.clear();
  clearIssues();
  getComments().length = 0;
  ISSUES.forEach(seed);

  const records = [];
  for (const issue of ISSUES) {
    await classify({ issueKey: issue.key, save: true, actor: 'acct-records-officer' });
  }

  await hold({ issueKey: 'GOV-233', reason: 'Litigation 2026-118 served 2026-12-01', actor: 'acct-records-officer' });
  await hold({ issueKey: 'GOV-318', reason: 'Complaint received; investigation open', actor: 'acct-records-officer' });
  await releaseHold({ issueKey: 'GOV-318', reason: 'Matter closed, decision to destroy recorded', actor: 'acct-records-officer' });
  await decide({
    issueKey: 'GOV-318',
    decision: 'destroy',
    rationale: 'Grievance closed in 2019 and the 7 year retention period ended; approved by the records officer.',
    actor: 'acct-records-officer',
  });

  for (const issue of ISSUES) {
    const { file } = await review({ issueKey: issue.key });
    const toolText = await dispositionReview({ issueKey: issue.key }, CTX);
    records.push({
      key: issue.key,
      file,
      toolText,
      classifyText: await classifyRecord({ issueKey: issue.key, summarise: false }, CTX),
    });
  }

  const registerSummary = await register({});
  const registerTool = await recordsComplianceRegister({}, CTX);
  const fileTool = await getRecordFile({ issueKey: 'GOV-318' }, CTX);
  const state = await bundleState();

  const payload = {
    generatedAt: new Date().toISOString(),
    today: new Date().toISOString().slice(0, 10),
    schedule: state.schedule,
    records,
    register: registerSummary,
    registerTool,
    fileTool,
    scheduleEntries: (await import('../src/core/classify.js')).bundledSchedule.entries.map((entry) => ({
      code: entry.code,
      series: entry.series,
      function: entry.function,
      retention: entry.retention,
      disposition: entry.disposition,
      sensitivity: entry.sensitivity,
      scope: entry.scope,
      basis: (entry.basis || []).map((b) => b.ref),
    })),
  };

  mkdirSync(resolve(ROOT, 'preview'), { recursive: true });
  const html = renderHtml(payload);
  const out = resolve(ROOT, 'preview/provenance-preview.html');
  writeFileSync(out, html);
  console.log(`wrote ${out} (${records.length} records, ${(html.length / 1024).toFixed(0)} KB)`);
}

function renderHtml(payload) {
  const data = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Provenance for Jira — preview</title>
<style>
  :root { --ink:#172B4D; --sub:#44546F; --line:#DCDFE4; --bg:#F7F8F9; --blue:#0C66E4; --green:#22A06B; --amber:#E56910; --red:#CA3521; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; color:var(--ink); background:var(--bg); }
  header { padding:20px 28px; background:#fff; border-bottom:1px solid var(--line); }
  h1 { margin:0 0 4px; font-size:20px; }
  .sub { color:var(--sub); font-size:13px; }
  main { display:grid; grid-template-columns: 250px minmax(0, 1fr); gap:20px; padding:20px 28px 40px; align-items:start; }
  .card { background:#fff; border:1px solid var(--line); border-radius:8px; padding:16px 18px; }
  .issue-list { display:flex; flex-direction:column; gap:6px; }
  .issue { text-align:left; border:1px solid transparent; background:#fff; border-radius:6px; padding:8px 10px; cursor:pointer; font:inherit; color:var(--ink); }
  .issue:hover { background:#F1F2F4; }
  .issue.active { border-color:var(--blue); background:#E9F2FF; }
  .issue .k { font-weight:600; font-size:13px; }
  .issue .s { font-size:12px; color:var(--sub); display:block; margin-top:2px; }
  .row { display:flex; gap:14px; align-items:flex-start; margin:6px 0; font-size:13px; }
  .row .label { width:96px; color:var(--sub); flex:none; }
  .pill { display:inline-block; padding:2px 8px; border-radius:10px; font-size:11px; font-weight:700; letter-spacing:.02em; text-transform:uppercase; }
  .pill.success { background:#DCFFF1; color:#216E4E; }
  .pill.warning { background:#FFF7D6; color:#7F5F01; }
  .pill.danger { background:#FFEDEB; color:#AE2E24; }
  .pill.information { background:#E9F2FF; color:#0055CC; }
  .pill.default { background:#F1F2F4; color:#44546F; }
  h2 { font-size:15px; margin:0 0 10px; }
  h3 { font-size:13px; margin:18px 0 8px; color:var(--sub); text-transform:uppercase; letter-spacing:.04em; }
  .banner { border-radius:6px; padding:10px 12px; font-size:13px; margin:12px 0; }
  .banner.warn { background:#FFF7D6; border-left:3px solid var(--amber); }
  .banner.info { background:#E9F2FF; border-left:3px solid var(--blue); }
  .audit { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:11.5px; color:var(--sub); line-height:1.7; }
  pre { background:#091E42; color:#DEEBFF; padding:12px 14px; border-radius:6px; overflow:auto; font-size:11.5px; line-height:1.55; max-height:280px; max-width:100%; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th, td { text-align:left; padding:7px 8px; border-bottom:1px solid var(--line); }
  th { font-size:11px; text-transform:uppercase; letter-spacing:.04em; color:var(--sub); }
  .stats { display:flex; gap:28px; margin:8px 0 16px; }
  .stat b { display:block; font-size:22px; }
  .stat span { font-size:12px; color:var(--sub); }
  .notice { font-size:12px; color:var(--sub); margin-top:10px; }
  code { background:#F1F2F4; padding:1px 5px; border-radius:4px; font-size:12px; }
</style>
</head>
<body>
<header>
  <h1>Provenance for Jira — records retention, disposition and hold</h1>
  <div class="sub">Preview built ${payload.generatedAt.slice(0, 16).replace('T', ' ')} UTC from the real engine · schedule <code>${payload.schedule.scheduleId}</code> v${payload.schedule.version} · ${payload.scheduleEntries.length} series · as of ${payload.today}. This page is a static preview; the deployed app renders the same data in the Jira issue panel and register.</div>
</header>
<main>
  <div class="card issue-list" id="issues"></div>
  <div>
    <div class="card" id="panel"></div>
    <div class="card" style="margin-top:20px" id="tools"></div>
    <div class="card" style="margin-top:20px">
      <h2>Records register</h2>
      <div class="stats" id="stats"></div>
      <table id="register"></table>
      <div class="notice">Register rows and totals are computed by <code>summarizeRegister()</code>, the same function behind the global page and the <code>records-compliance-register</code> MCP tool.</div>
    </div>
  </div>
</main>
<script>
const DATA = ${data};
const PILL = { ACTIVE:'success', DUE_SOON:'warning', DUE:'danger', ON_HOLD:'information', PERMANENT:'default', UNCLASSIFIED:'default', AWAITING_ANCHOR:'warning' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const pill = (state, label) => '<span class="pill ' + (PILL[state] || 'default') + '">' + esc(label) + '</span>';

function renderPanel(record) {
  const f = record.file, d = f.disposition, s = f.series;
  const hold = f.hold || {};
  let html = '';
  html += '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">';
  html += '<div><h2 style="margin-bottom:2px">' + esc(s ? s.name : 'Unclassified record') + '</h2>';
  html += '<div class="sub">' + esc(f.issue.key) + ' · ' + esc(s ? s.code + ' · ' + s.function + ' · ' + (s.sensitivity || 'unspecified') + ' sensitivity' : 'no retention series assigned') + '</div></div>';
  html += pill(d.state, d.stateLabel) + '</div>';
  if (hold.active) {
    html += '<div class="banner warn"><b>Legal hold in force.</b> ' + esc(hold.reason || '') + '. Placed ' + esc(String(hold.placedAt || '').slice(0,10)) + '. Disposition is suspended.</div>';
  }
  if (s) {
    html += '<div class="row"><div class="label">Retention</div><div>' + esc(d.retentionLabel) + ' from ' + esc(d.triggerLabel) + (d.dueDate ? ' · due <b>' + esc(d.dueDate) + '</b>' : '') + (typeof d.daysRemaining === 'number' ? ' · ' + (d.daysRemaining >= 0 ? d.daysRemaining + ' days left' : Math.abs(d.daysRemaining) + ' days overdue') : '') + '</div></div>';
    html += '<div class="row"><div class="label">Disposition</div><div>' + esc(d.actionLabel) + '</div></div>';
    html += '<div class="row"><div class="label">Basis</div><div class="sub">' + esc((s.citations || []).map(c => c.ref).join('; ')) + '</div></div>';
  }
  html += '<div class="banner info"><b>' + esc(d.stateLabel) + '.</b> ' + esc(d.reason) + '<br><span class="sub">Next step: ' + esc(d.nextStep) + '</span></div>';
  if (f.classification && f.classification.matched) {
    html += '<div class="row"><div class="label">Evidence</div><div class="sub">' + esc(f.classification.matched.join(', ')) + ' · ' + Math.round((f.classification.confidence || 0) * 100) + '% confidence · method ' + esc(f.classification.method) + '</div></div>';
  }
  html += '<h3>Audit chain</h3><div class="audit">' + f.audit.entries + ' entries · ' + (f.audit.chainValid ? 'verified' : 'BROKEN') + ' · head ' + esc(f.audit.head.slice(0, 24)) + '…<br>';
  html += f.audit.recent.map(e => '#' + e.seq + ' ' + esc(String(e.at).slice(0,16).replace('T',' ')) + ' · ' + esc(e.action) + ' · ' + esc(e.hash.slice(0,12)) + '…').join('<br>') + '</div>';
  return html;
}

function renderTools(record) {
  return '<h2>What an agent sees</h2><div class="sub" style="margin-bottom:10px">The <code>disposition-review</code> MCP tool result for this issue, verbatim.</div><pre>' + esc(record.toolText) + '</pre>'
    + '<h3>Record file export</h3><div class="sub" style="margin-bottom:10px">The <code>get-record-file</code> tool result for GOV-318 after a destroy decision was recorded.</div><pre>' + esc(DATA.fileTool) + '</pre>';
}

function renderRegister() {
  const t = DATA.register.totals;
  document.getElementById('stats').innerHTML = [
    [t.records, 'records tracked'], [t.coveragePct + '%', 'classified'], [t.due, 'due now'], [t.dueSoon, 'due ≤ 90 days'], [t.onHold, 'on legal hold'], [t.disposed, 'disposed'], [t.auditBreaks, 'audit breaks'],
  ].map(([v, l]) => '<div class="stat"><b>' + v + '</b><span>' + l + '</span></div>').join('');
  const rows = DATA.register.rows.map(r =>
    '<tr><td><b>' + esc(r.issueKey) + '</b></td><td>' + esc(r.series ? r.seriesCode + ' · ' + r.series : 'Unclassified') + '</td><td>' + pill(r.state, r.stateLabel) + '</td><td>' + esc(r.dueDate || '') + (r.hold ? ' · HOLD' : '') + '</td></tr>'
  ).join('');
  document.getElementById('register').innerHTML = '<thead><tr><th>Issue</th><th>Series</th><th>State</th><th>Due</th></tr></thead><tbody>' + rows + '</tbody>';
}

function select(key) {
  const record = DATA.records.find(r => r.key === key);
  document.querySelectorAll('.issue').forEach(el => el.classList.toggle('active', el.dataset.key === key));
  document.getElementById('panel').innerHTML = renderPanel(record);
  document.getElementById('tools').innerHTML = renderTools(record);
}

document.getElementById('issues').innerHTML = DATA.records.map(r => {
  const f = r.file;
  return '<button class="issue" data-key="' + f.issue.key + '"><span class="k">' + esc(f.issue.key) + '</span><span class="s">' + esc(f.series ? f.series.code + ' · ' + f.disposition.stateLabel : 'Unclassified') + '</span></button>';
}).join('');
document.querySelectorAll('.issue').forEach(el => el.addEventListener('click', () => select(el.dataset.key)));
renderRegister();
select('GOV-207');
</script>
</body>
</html>`;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
