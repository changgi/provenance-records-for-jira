import { computeDisposition, STATES } from './disposition.js';

/**
 * The records register: an org-wide view built only from what the app itself
 * recorded, so every number on the page can be traced back to an audit chain.
 */
export function summarizeRegister(records, { now = new Date(), dueSoonDays = 90 } = {}) {
  const rows = records.map((item) => {
    const disposition = computeDisposition(item.entry, item.record || {}, { now, reviewWindowDays: dueSoonDays });
    return {
      issueKey: item.issueKey,
      summary: item.summary || item.record?.summary || null,
      seriesCode: item.entry?.code || null,
      series: item.entry?.series || null,
      function: item.entry?.function || null,
      state: disposition.state,
      stateLabel: disposition.stateLabel,
      disposition,
      dueDate: disposition.dueDate,
      daysRemaining: disposition.daysRemaining,
      hold: item.record?.hold?.active ? item.record.hold : null,
      auditEntries: item.auditCount || 0,
      auditValid: item.auditValid !== false,
    };
  });

  const count = (state) => rows.filter((row) => row.state === state).length;
  const classified = rows.filter((row) => row.state !== STATES.UNCLASSIFIED).length;

  const byFunction = new Map();
  for (const row of rows) {
    const key = row.function || 'Unclassified';
    const bucket = byFunction.get(key) || { function: key, total: 0, due: 0, hold: 0, permanent: 0 };
    bucket.total += 1;
    if (row.state === STATES.DUE) bucket.due += 1;
    if (row.state === STATES.ON_HOLD) bucket.hold += 1;
    if (row.state === STATES.PERMANENT) bucket.permanent += 1;
    byFunction.set(key, bucket);
  }

  const urgency = (row) =>
    row.state === STATES.DUE ? 0 : row.state === STATES.DUE_SOON ? 1 : row.state === STATES.ON_HOLD ? 2 : row.state === STATES.DISPOSED ? 4 : 3;
  const sorted = [...rows].sort((a, b) => {
    const byState = urgency(a) - urgency(b);
    if (byState !== 0) return byState;
    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  });

  return {
    totals: {
      records: rows.length,
      classified,
      unclassified: rows.length - classified,
      coveragePct: rows.length ? Math.round((classified / rows.length) * 100) : 0,
      active: count(STATES.ACTIVE),
      dueSoon: count(STATES.DUE_SOON),
      due: count(STATES.DUE),
      onHold: count(STATES.ON_HOLD),
      permanent: count(STATES.PERMANENT),
      disposed: count(STATES.DISPOSED),
      awaitingAnchor: count(STATES.AWAITING_ANCHOR),
      auditBreaks: rows.filter((row) => row.auditValid === false).length,
    },
    byFunction: Array.from(byFunction.values()).sort((a, b) => b.total - a.total),
    rows: sorted,
    attention: sorted.filter((row) => row.state === STATES.DUE || row.state === STATES.DUE_SOON).slice(0, 10),
    asOf: new Date(now).toISOString().slice(0, 10),
  };
}
