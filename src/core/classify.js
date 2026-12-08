import { schedule as bundled } from './schedule.data.js';

export const REQUIRED_ENTRY_FIELDS = ['code', 'function', 'series', 'retention', 'disposition', 'keywords', 'basis'];
export const VALID_DISPOSITIONS = ['transfer', 'destroy', 'review', 'retain'];

const STOPWORDS = new Set(['the', 'and', 'of', 'for', 'a', 'an', 'to', 'in', 'on', 'record', 'records', 'file', 'files']);

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  const normalized = normalize(text);
  return normalized ? normalized.split(' ') : [];
}

/**
 * Document frequency of each keyword across the schedule. A keyword that only
 * one series uses is far better evidence than one shared by six series, so the
 * classifier weights it accordingly. Computed once per schedule load.
 */
export function buildIndex(schedule) {
  const df = new Map();
  for (const entry of schedule.entries) {
    for (const keyword of entry.keywords || []) {
      const key = normalize(keyword);
      df.set(key, (df.get(key) || 0) + 1);
    }
  }
  const total = schedule.entries.length || 1;
  const weights = new Map();
  for (const [keyword, count] of df) {
    weights.set(keyword, count <= 1 ? 2 : count <= 3 ? 1.5 : 1);
  }
  return { schedule, df, weights, total };
}

function scoreEntry(entry, tokens, paddedText, index) {
  const matched = [];
  let raw = 0;

  for (const keyword of entry.keywords || []) {
    const key = normalize(keyword);
    if (!key) continue;
    const weight = index.weights.get(key) ?? 1;
    if (key.includes(' ')) {
      if (paddedText.includes(` ${key} `)) {
        raw += 3 * weight;
        matched.push(keyword);
      }
      continue;
    }
    const hit = tokens.some((token) => token.startsWith(key) || (key.length >= 6 && token.length >= 4 && key.startsWith(token)));
    if (hit) {
      raw += weight;
      matched.push(keyword);
    }
  }

  const seriesTokens = tokenize(entry.series).filter((token) => !STOPWORDS.has(token) && token.length > 3);
  let seriesHits = 0;
  for (const token of seriesTokens) {
    if (tokens.some((candidate) => candidate === token || candidate.startsWith(token))) {
      seriesHits += 1;
      matched.push(token);
    }
  }
  raw += Math.min(seriesHits, 3) * 0.75;

  return { raw: Number(raw.toFixed(2)), matched: Array.from(new Set(matched)) };
}

/**
 * Classifies free text (an issue summary + description, a Confluence page, or a
 * user's question) against the functional retention schedule.
 *
 * The classifier is a transparent keyword/evidence model, not an LLM: it returns
 * the candidates, the terms that matched and a confidence. When the evidence is
 * thin it refuses to guess and returns UNCLASSIFIED, which is the behaviour a
 * records officer needs in order to trust the tool.
 */
export function classifyText(text, index, options = {}) {
  const tokens = tokenize(text);
  const paddedText = ` ${tokens.join(' ')} `;
  const limit = options.limit || 3;

  if (tokens.length === 0) {
    return {
      status: 'UNCLASSIFIED',
      best: null,
      candidates: [],
      matchedTerms: [],
      confidence: 0,
      explanation: 'No text was supplied, so there is nothing to match against the schedule.',
    };
  }

  const scored = index.schedule.entries
    .map((entry) => {
      const { raw, matched } = scoreEntry(entry, tokens, paddedText, index);
      return {
        code: entry.code,
        series: entry.series,
        function: entry.function,
        disposition: entry.disposition,
        retention: entry.retention,
        raw,
        confidence: Number((raw / (raw + 3)).toFixed(3)),
        matched: matched.slice(0, 8),
      };
    })
    .filter((candidate) => candidate.raw > 0)
    .sort((a, b) => b.raw - a.raw);

  const candidates = scored.slice(0, limit);
  const best = candidates[0] || null;
  const strongEnough = best && best.confidence >= 0.5 && best.matched.length >= 2;

  return {
    status: strongEnough ? 'CLASSIFIED' : 'UNCLASSIFIED',
    best: strongEnough ? best : best,
    candidates,
    matchedTerms: best ? best.matched : [],
    confidence: best ? best.confidence : 0,
    explanation: strongEnough
      ? `${best.series} (${best.code}) matched on ${best.matched.slice(0, 4).join(', ')} with ${Math.round(best.confidence * 100)}% confidence.`
      : best
        ? `Only weak evidence (${best.matched.join(', ') || 'no terms'}). A records officer should confirm the series rather than accept a guess.`
        : 'Nothing in the schedule matched this text. Assign a series manually.',
  };
}

export function searchSchedule(query, index, options = {}) {
  const tokens = tokenize(query);
  const paddedText = ` ${tokens.join(' ')} `;
  const limit = options.limit || 5;
  if (tokens.length === 0) {
    return index.schedule.entries.slice(0, limit).map((entry) => ({ entry, raw: 0, matched: [] }));
  }
  return index.schedule.entries
    .map((entry) => {
      const haystack = ` ${normalize(`${entry.code} ${entry.series} ${entry.function} ${entry.scope} ${(entry.keywords || []).join(' ')}`)} `;
      let raw = 0;
      const matched = [];
      for (const token of tokens) {
        if (haystack.includes(` ${token}`)) {
          raw += 1;
          matched.push(token);
        }
      }
      return { entry, raw, matched };
    })
    .filter((result) => result.raw > 0)
    .sort((a, b) => b.raw - a.raw)
    .slice(0, limit);
}

export function getEntry(code, index) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  return index.schedule.entries.find((entry) => entry.code.toUpperCase() === normalizedCode) || null;
}

/**
 * Accepts an organisation's own schedule. Every entry is checked so that a bad
 * import fails loudly at import time rather than mid-disposition.
 */
export function validateSchedule(candidate) {
  const problems = [];
  if (!candidate || typeof candidate !== 'object') return { ok: false, problems: ['Schedule must be a JSON object.'] };
  if (!Array.isArray(candidate.entries) || candidate.entries.length === 0) {
    return { ok: false, problems: ['Schedule must contain a non-empty "entries" array.'] };
  }
  const seen = new Set();
  candidate.entries.forEach((entry, i) => {
    const where = `entries[${i}]${entry?.code ? ` (${entry.code})` : ''}`;
    for (const field of REQUIRED_ENTRY_FIELDS) {
      if (entry?.[field] === undefined || entry?.[field] === null || entry?.[field] === '') {
        problems.push(`${where}: missing "${field}".`);
      }
    }
    if (entry?.code) {
      const code = String(entry.code).toUpperCase();
      if (seen.has(code)) problems.push(`${where}: duplicate code "${entry.code}".`);
      seen.add(code);
    }
    if (entry?.disposition && !VALID_DISPOSITIONS.includes(entry.disposition)) {
      problems.push(`${where}: disposition "${entry.disposition}" must be one of ${VALID_DISPOSITIONS.join(', ')}.`);
    }
    if (entry?.retention && !entry.retention.period) problems.push(`${where}: retention.period is required.`);
    if (entry?.keywords && !Array.isArray(entry.keywords)) problems.push(`${where}: keywords must be an array.`);
    if (entry?.basis && !Array.isArray(entry.basis)) problems.push(`${where}: basis must be an array.`);
  });
  return { ok: problems.length === 0, problems };
}

export function loadSchedule(scheduleObject) {
  const schedule = scheduleObject || bundled;
  return buildIndex(schedule);
}

export const bundledSchedule = bundled;
