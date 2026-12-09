import ResolverImport from '@forge/resolver';
import {
  classify,
  assignSeries,
  review,
  decide,
  hold,
  releaseHold,
  register,
  explain,
  importSchedule,
  saveSettings,
  bundleState,
} from '../service/records.js';
import { loadContext } from '../service/records.js';

/**
 * Resolvers back the issue panel and the register page. They share the service
 * layer with the MCP tools, so a decision taken in the UI and a decision taken by
 * an agent go through exactly the same guardrails and write the same audit
 * entries.
 */
// @forge/resolver is CommonJS (exports.default = Resolver). Depending on how the
// bundler interops it, the default import can arrive as the class itself or as a
// namespace object holding it, so pick the constructor either way.
const Resolver = ResolverImport?.default ?? ResolverImport;
const resolver = new Resolver();

const issueKeyFrom = (context) => context?.extension?.issue?.key || context?.extension?.issue?.id || null;
const actorFrom = (context) => context?.accountId || 'unknown';

resolver.define('getPanelData', async ({ context }) => {
  const issueKey = issueKeyFrom(context);
  if (!issueKey) return { ok: false, message: 'This panel is only available on a Jira issue.' };
  const { file, record } = await review({ issueKey });
  const state = await bundleState();
  return {
    ok: true,
    file,
    hasClassification: Boolean(record.classification?.code),
    plan: {
      schedule: state.schedule,
      usingCustomSchedule: state.usingCustomSchedule,
      reviewWindowDays: state.settings.reviewWindowDays,
    },
  };
});

resolver.define('classifyIssue', async ({ context, payload }) => {
  const issueKey = issueKeyFrom(context);
  const result = await classify({ issueKey, save: true, actor: actorFrom(context) });
  return {
    ok: true,
    status: result.result.status,
    best: result.result.best,
    candidates: result.result.candidates,
    explanation: result.result.explanation,
  };
});

resolver.define('assignSeries', async ({ context, payload }) => {
  const issueKey = issueKeyFrom(context);
  const entry = String(payload?.code || '').trim().toUpperCase();
  if (!entry) return { ok: false, message: 'Choose a series.' };
  await assignSeries({ issueKey, code: entry, actor: actorFrom(context), rationale: payload?.rationale });
  const { file } = await review({ issueKey });
  return { ok: true, file };
});

resolver.define('recordDecision', async ({ context, payload }) => {
  const issueKey = issueKeyFrom(context);
  const result = await decide({
    issueKey,
    decision: payload?.decision,
    rationale: payload?.rationale,
    override: Boolean(payload?.override),
    actor: actorFrom(context),
  });
  if (!result.ok) return result;
  return { ok: true, decision: result.decision, comment: result.comment, file: result.file };
});

resolver.define('placeHold', async ({ context, payload }) => {
  const issueKey = issueKeyFrom(context);
  const result = await hold({
    issueKey,
    reason: payload?.reason,
    reviewOn: payload?.reviewOn,
    actor: actorFrom(context),
  });
  if (!result.ok) return result;
  const { file } = await review({ issueKey });
  return { ok: true, file };
});

resolver.define('releaseHold', async ({ context, payload }) => {
  const issueKey = issueKeyFrom(context);
  const result = await releaseHold({ issueKey, reason: payload?.reason, actor: actorFrom(context) });
  if (!result.ok) return result;
  const { file } = await review({ issueKey });
  return { ok: true, file };
});

resolver.define('getRegister', async ({ context, payload }) => {
  const summary = await register({ projectKey: payload?.projectKey, state: payload?.state });
  return { ok: true, summary };
});

resolver.define('getSchedule', async () => {
  const { schedule, settings, index } = await loadContext();
  return {
    ok: true,
    meta: {
      scheduleId: schedule.scheduleId,
      title: schedule.title,
      version: schedule.version,
      jurisdiction: schedule.jurisdiction,
      authority: schedule.authority,
      notice: schedule.notice,
    },
    settings,
    entries: schedule.entries.map((entry) => ({
      code: entry.code,
      series: entry.series,
      function: entry.function,
      retention: entry.retention,
      disposition: entry.disposition,
      sensitivity: entry.sensitivity,
      basis: (entry.basis || []).map((b) => b.ref || b),
    })),
  };
});

resolver.define('explainRule', async ({ payload }) => explain(payload?.code));

resolver.define('importSchedule', async ({ context, payload }) => {
  const candidate = typeof payload?.schedule === 'string' ? JSON.parse(payload.schedule) : payload?.schedule;
  return importSchedule(candidate, actorFrom(context));
});

resolver.define('saveSettings', async ({ context, payload }) => {
  const saved = await saveSettings(payload || {}, actorFrom(context));
  return { ok: true, settings: saved };
});

export const handler = resolver.getDefinitions();
