import api, { route } from '@forge/api';

/** Text out of an Atlassian Document Format body. */
export function adfToText(node, depth = 0) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map((child) => adfToText(child, depth)).join('');
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  const children = (node.content || []).map((child) => adfToText(child, depth + 1)).join('');
  const block = ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow', 'decisionItem', 'taskItem'];
  if (node.type === 'listItem') return `${'  '.repeat(Math.max(0, depth - 1))}- ${children}\n`;
  if (block.includes(node.type)) return `${children}\n`;
  return children;
}

function normaliseIssue(payload) {
  const fields = payload?.fields || {};
  return {
    key: payload?.key,
    id: payload?.id,
    summary: fields.summary || '',
    description: adfToText(fields.description).trim(),
    createdOn: fields.created ? String(fields.created).slice(0, 10) : null,
    closedOn: fields.resolutiondate ? String(fields.resolutiondate).slice(0, 10) : null,
    updatedOn: fields.updated ? String(fields.updated).slice(0, 10) : null,
    status: fields.status?.name || null,
    projectKey: fields.project?.key || null,
    projectName: fields.project?.name || null,
    issueType: fields.issuetype?.name || null,
    labels: fields.labels || [],
    url: payload?.self || null,
  };
}

/**
 * Reads one issue. We ask only for the fields a retention decision needs, which
 * keeps the call fast and the app's data footprint small.
 */
export async function getIssue(issueKey) {
  const fields = 'summary,description,resolutiondate,created,updated,status,project,issuetype,labels';
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=${fields}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const detail = await res.text();
    const error = new Error(`Jira returned ${res.status} for ${issueKey}: ${detail.slice(0, 300)}`);
    error.status = res.status;
    throw error;
  }
  return normaliseIssue(await res.json());
}

/**
 * Writes the decision memo onto the issue. The comment is what makes the
 * decision visible to the humans in Jira; it is attempted as the acting user so
 * the comment is attributed to them, and falls back to the app identity when the
 * call has no user context (for example a scheduled automation).
 */
export async function addDecisionComment(issueKey, adfBody) {
  const body = JSON.stringify({ body: adfBody });
  const options = {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body,
  };

  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, options);
    if (res.ok) {
      const json = await res.json();
      return { id: json.id, as: 'user' };
    }
    if (![401, 403].includes(res.status)) {
      const detail = await res.text();
      throw new Error(`Could not comment on ${issueKey}: ${res.status} ${detail.slice(0, 200)}`);
    }
  } catch (error) {
    if (error.status && error.status !== 401 && error.status !== 403) throw error;
  }

  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, options);
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Could not comment on ${issueKey} as the app: ${res.status} ${detail.slice(0, 200)}`);
  }
  const json = await res.json();
  return { id: json.id, as: 'app' };
}

export async function getMyself() {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = await res.json();
    return { accountId: json.accountId, displayName: json.displayName };
  } catch {
    return null;
  }
}
