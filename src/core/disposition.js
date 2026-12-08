import { addPeriod, daysBetween, parsePeriod, resolveAnchor, TRIGGER_LABELS, toISODate } from './periods.js';

export const STATES = {
  UNCLASSIFIED: 'UNCLASSIFIED',
  AWAITING_ANCHOR: 'AWAITING_ANCHOR',
  PERMANENT: 'PERMANENT',
  ACTIVE: 'ACTIVE',
  DUE_SOON: 'DUE_SOON',
  DUE: 'DUE',
  ON_HOLD: 'ON_HOLD',
  DISPOSED: 'DISPOSED',
};

export const STATE_LABELS = {
  UNCLASSIFIED: 'Unclassified',
  AWAITING_ANCHOR: 'Needs a date',
  PERMANENT: 'Permanent',
  ACTIVE: 'Active',
  DUE_SOON: 'Due soon',
  DUE: 'Due',
  ON_HOLD: 'On hold',
  DISPOSED: 'Disposed',
};

export const ACTION_LABELS = {
  transfer: 'Transfer to archival authority',
  destroy: 'Destroy after approval',
  review: 'Review by a records officer',
  retain: 'Retain',
};

const DEFAULT_REVIEW_WINDOW_DAYS = 90;

/**
 * The single place where a disposition decision is derived.
 *
 * Everything here is deterministic arithmetic over the schedule entry, the
 * record's anchor date and its holds. No model is involved, so the same inputs
 * always produce the same decision, and every branch is explainable to an
 * auditor.
 */
export function computeDisposition(entry, record = {}, options = {}) {
  const now = toISODate(options.now || new Date());
  const reviewWindowDays = Number(options.reviewWindowDays || DEFAULT_REVIEW_WINDOW_DAYS);
  const hold = record.hold && record.hold.active ? record.hold : null;

  if (!entry) {
    return {
      state: STATES.UNCLASSIFIED,
      stateLabel: STATE_LABELS.UNCLASSIFIED,
      reason: 'No retention series has been assigned to this record yet.',
      dueDate: null,
      daysRemaining: null,
      action: null,
      actionLabel: null,
      nextStep: 'Classify the record against the retention schedule.',
      blockedByHold: false,
      reviewWindowDays,
      asOf: now,
    };
  }

  const period = parsePeriod(entry.retention?.period);
  const { anchorISO, anchorField, trigger } = resolveAnchor(entry, record);
  const triggerLabel = TRIGGER_LABELS[trigger] || trigger;
  const action = entry.disposition || 'review';

  const base = {
    seriesCode: entry.code,
    series: entry.series,
    retentionLabel: period ? period.label : String(entry.retention?.period ?? 'unknown'),
    trigger,
    triggerLabel,
    anchorDate: anchorISO,
    anchorField,
    action,
    actionLabel: ACTION_LABELS[action] || action,
    reviewWindowDays,
    asOf: now,
    blockedByHold: Boolean(hold),
  };

  const decided = record.decided || record.disposal || null;
  if (decided && ['destroy', 'transfer'].includes(decided.decision)) {
    return {
      ...base,
      state: STATES.DISPOSED,
      stateLabel: STATE_LABELS.DISPOSED,
      reason: `${decided.decision === 'destroy' ? 'Destruction' : 'Transfer'} recorded on ${String(decided.at || '').slice(0, 10)}. The record file and its audit chain are kept as evidence.`,
      dueDate: null,
      daysRemaining: null,
      decidedAt: decided.at || null,
      decision: decided.decision,
      nextStep: 'No further disposition action. Export the record file if it is needed for an audit.',
    };
  }

  if (!period) {
    return {
      ...base,
      state: STATES.UNCLASSIFIED,
      stateLabel: STATE_LABELS.UNCLASSIFIED,
      reason: `The retention period "${entry.retention?.period}" could not be read.`,
      dueDate: null,
      daysRemaining: null,
      nextStep: 'Correct the schedule entry.',
    };
  }

  if (period.permanent || entry.disposition === 'retain') {
    const transferNote =
      entry.disposition === 'transfer'
        ? 'Transfer it to the archival authority when the case is closed.'
        : 'No action required.';
    return {
      ...base,
      state: STATES.PERMANENT,
      stateLabel: STATE_LABELS.PERMANENT,
      reason: 'This series is retained permanently; no destruction falls due.',
      dueDate: null,
      daysRemaining: null,
      nextStep: hold ? 'Keep the legal hold in place.' : transferNote,
    };
  }

  if (!anchorISO) {
    return {
      ...base,
      state: STATES.AWAITING_ANCHOR,
      stateLabel: STATE_LABELS.AWAITING_ANCHOR,
      reason: `The clock starts at ${triggerLabel}, and that date is not recorded on the issue.`,
      dueDate: null,
      daysRemaining: null,
      nextStep: `Record the ${triggerLabel} date (typically the issue's resolution date).`,
    };
  }

  const dueDate = addPeriod(anchorISO, period);
  const daysRemaining = daysBetween(now, dueDate);

  if (hold) {
    return {
      ...base,
      state: STATES.ON_HOLD,
      stateLabel: STATE_LABELS.ON_HOLD,
      reason: `A legal hold is in force (${hold.reason || 'no reason recorded'}). Disposition is suspended.`,
      dueDate,
      daysRemaining,
      nextStep: 'Release the hold, or keep it and re-review by the hold review date.',
    };
  }

  if (daysRemaining < 0) {
    return {
      ...base,
      state: STATES.DUE,
      stateLabel: STATE_LABELS.DUE,
      reason: `The ${base.retentionLabel.toLowerCase()} retention period ended on ${dueDate} (${Math.abs(daysRemaining)} day(s) ago).`,
      dueDate,
      daysRemaining,
      overdueDays: Math.abs(daysRemaining),
      nextStep: `Record the decision: ${ACTION_LABELS[action] || action}.`,
    };
  }

  if (daysRemaining <= reviewWindowDays) {
    return {
      ...base,
      state: STATES.DUE_SOON,
      stateLabel: STATE_LABELS.DUE_SOON,
      reason: `Disposition falls due on ${dueDate}, ${daysRemaining} day(s) from ${now}.`,
      dueDate,
      daysRemaining,
      nextStep: 'Prepare the review and line up the approver.',
    };
  }

  return {
    ...base,
    state: STATES.ACTIVE,
    stateLabel: STATE_LABELS.ACTIVE,
    reason: `Retained until ${dueDate} (${daysRemaining} day(s) from ${now}).`,
    dueDate,
    daysRemaining,
    nextStep: 'No action required.',
  };
}

/**
 * Guardrails for a human decision. The app refuses the two mistakes that cost
 * organisations the most: destroying a record under hold, and destroying a
 * series that the schedule says must be transferred.
 */
export function validateDecision(entry, record, decision, now = new Date()) {
  const problems = [];
  const disposition = computeDisposition(entry, record, { now });
  const allowed = ['transfer', 'destroy', 'review', 'retain'];

  if (!allowed.includes(decision)) {
    problems.push({ code: 'UNKNOWN_DECISION', message: `"${decision}" is not one of ${allowed.join(', ')}.` });
  }
  if (record?.hold?.active) {
    problems.push({ code: 'LEGAL_HOLD', message: 'A legal hold is in force. Release it before recording a disposition.' });
  }
  if (decision === 'destroy' && entry?.disposition === 'transfer') {
    problems.push({
      code: 'SCHEDULE_CONFLICT',
      message: `The schedule requires transfer for ${entry.code}, not destruction. Override requires an authorised rationale.`,
    });
  }
  if (decision === 'destroy' && (disposition.daysRemaining ?? -1) > 0) {
    problems.push({
      code: 'EARLY_DESTRUCTION',
      message: `The retention period does not end until ${disposition.dueDate}. Early destruction needs an override rationale.`,
    });
  }
  if (decision === 'transfer' && entry?.disposition === 'destroy') {
    problems.push({
      code: 'SCHEDULE_CONFLICT',
      message: `The schedule requires destruction for ${entry.code}. Transferring it instead needs an override rationale.`,
    });
  }
  return { allowed: problems.length === 0, problems, disposition };
}

export function assertRationale(rationale, override) {
  const text = String(rationale || '').trim();
  const min = override ? 20 : 0;
  if (text.length < min) {
    return { ok: false, message: `A rationale of at least ${min} characters is required to override the schedule.` };
  }
  return { ok: true };
}
