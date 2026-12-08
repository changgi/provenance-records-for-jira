/**
 * Retention period arithmetic. Dates are handled as plain YYYY-MM-DD strings in
 * UTC so that a decision recorded in Seoul and reviewed in Sydney cannot drift
 * by a day.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function parsePeriod(periodText) {
  const text = String(periodText || '').trim().toLowerCase();
  if (text === 'permanent' || text === 'permanent (open)' || text === 'open') {
    return { permanent: true, days: null, label: 'Permanent' };
  }
  const match = text.match(/^(\d+)\s*(year|years|month|months|day|days|yr|yrs|mo|d)$/);
  if (!match) return null;
  const n = Number(match[1]);
  const unit = match[2];
  if (unit.startsWith('y')) return { permanent: false, days: n * 365, years: n, label: `${n} year${n === 1 ? '' : 's'}` };
  if (unit.startsWith('m')) return { permanent: false, days: n * 30, months: n, label: `${n} month${n === 1 ? '' : 's'}` };
  return { permanent: false, days: n, days_only: n, label: `${n} day${n === 1 ? '' : 's'}` };
}

/**
 * "Today" in the site's time zone. Disposition dates are calendar dates, so a
 * record that falls due on the 9th must fall due on the 9th in Seoul even when
 * the Forge runtime clock is still on the 8th in UTC.
 */
export function todayInZone(timeZone = 'UTC', now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function toISODate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function addPeriod(anchorISO, period) {
  if (!anchorISO || !period || period.permanent) return null;
  const [y, m, d] = anchorISO.split('-').map(Number);
  if (period.years) {
    // 29 Feb + 1 year is the last day of February, not 1 March.
    const targetYear = y + period.years;
    const lastDay = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
    return `${targetYear}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
  }
  if (period.months) {
    const zeroBased = (m - 1) + period.months;
    const targetYear = y + Math.floor(zeroBased / 12);
    const targetMonth = ((zeroBased % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + (period.days_only || 0));
  return date.toISOString().slice(0, 10);
}

export function daysBetween(fromISO, toISO) {
  const a = new Date(`${fromISO}T00:00:00Z`).getTime();
  const b = new Date(`${toISO}T00:00:00Z`).getTime();
  return Math.round((b - a) / DAY_MS);
}

export const TRIGGER_LABELS = {
  closure: 'closure of the record',
  creation: 'creation of the record',
  expiry: 'expiry of the agreement',
  separation: 'separation of the employee',
  finalisation: 'finalisation of the matter',
  superseded: 'the instrument being superseded',
};

/**
 * A record needs an anchor date (normally its closure) before a due date can be
 * computed. We never invent one: an unknown anchor yields AWAITING_ANCHOR and a
 * human is asked for the date.
 */
export function resolveAnchor(entry, record) {
  const trigger = entry?.retention?.trigger || 'closure';
  const candidates = {
    closure: ['closedOn', 'resolutionDate', 'updatedAt'],
    creation: ['createdOn', 'createdAt'],
    expiry: ['expiresOn', 'closedOn'],
    separation: ['separatedOn', 'closedOn'],
    finalisation: ['finalisedOn', 'closedOn'],
    superseded: ['supersededOn', 'closedOn'],
  }[trigger] || ['closedOn'];

  for (const key of candidates) {
    const value = toISODate(record?.[key]);
    if (value) return { anchorISO: value, anchorField: key, trigger };
  }
  return { anchorISO: null, anchorField: null, trigger };
}
