/**
 * In-memory stand-in for @forge/api, used only by the integration tests.
 *
 * It implements the three things the app touches: Forge storage, the Jira REST
 * client (as the app and as the user) and the `route` tagged template. That lets
 * the tools, service layer and audit chain be tested end to end on Node, without
 * an Atlassian site.
 */
const store = new Map();
const issues = new Map();
const comments = [];

export const kvs = {
  async get(key) {
    return store.has(key) ? JSON.parse(store.get(key)) : undefined;
  },
  async set(key, value) {
    const serialised = JSON.stringify(value);
    if (serialised.length > 240 * 1024) throw new Error(`value for ${key} exceeds 240KB`);
    store.set(key, serialised);
  },
  async delete(key) {
    store.delete(key);
  },
  clear() {
    store.clear();
  },
  dump() {
    return Object.fromEntries(store);
  },
};

// Legacy alias kept so tests can import either name.
export const storage = kvs;

export function seedIssue(issue) {
  issues.set(issue.key, issue);
}

export function clearIssues() {
  issues.clear();
}

export function getComments() {
  return comments;
}

export function route(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => {
    out += String(value) + strings[i + 1];
  });
  return out;
}

async function requestJira(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  const issueMatch = url.match(/^\/rest\/api\/3\/issue\/([A-Za-z0-9-]+)(\/comment)?(\?.*)?$/);
  if (issueMatch) {
    const [, key, comment, query] = issueMatch;
    if (method === 'GET' && !comment) {
      const found = issues.get(key);
      if (!found) {
        return { ok: false, status: 404, text: async () => `{"errorMessages":["Issue does not exist or you do not have permission to see it."]}` };
      }
      return { ok: true, status: 200, json: async () => found };
    }
    if (method === 'POST' && comment) {
      const body = JSON.parse(options.body || '{}');
      const id = String(10000 + comments.length);
      comments.push({ issueKey: key, id, body: body.body, at: new Date().toISOString() });
      return { ok: true, status: 200, json: async () => ({ id }) };
    }
  }

  if (url === '/rest/api/3/myself') {
    return { ok: true, status: 200, json: async () => ({ accountId: 'user-1', displayName: 'Records Officer' }) };
  }

  return { ok: false, status: 404, text: async () => `unmocked endpoint ${method} ${url}` };
}

const client = {
  asApp: () => ({ requestJira, requestConfluence: requestJira }),
  asUser: () => ({ requestJira, requestConfluence: requestJira }),
};

export default client;
