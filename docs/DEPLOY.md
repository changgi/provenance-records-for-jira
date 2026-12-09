# Deploying Provenance for Jira

> 창기님용 요약: 아래 1~6단계만 하시면 됩니다. `forge register`가 `manifest.yml`의
> `app.id`를 자동으로 채우고, `forge deploy` → `forge install` 순서로 설치합니다.
> 6번(설치 링크)은 **CLI가 아니라 개발자 콘솔의 Distribution 화면**에서 Sharing을
> 켜야 나옵니다(`forge share`는 CLI 16에서 없어졌습니다). 3번에서 브라우저 로그인 창이
> 뜨면 Atlassian 계정으로 로그인해 주세요.

## Live deployment (2026-12-09)

| | |
| --- | --- |
| App id | `ari:cloud:ecosystem::app/aa1e7d77-822d-4376-9e07-1343686cf029` |
| Developer Space | `changgi` |
| Production version | 2.1.0 |
| Installed on | `one-atlas-aoyb.atlassian.net` (free Forge demo site, Jira) |
| Register page | `/jira/apps/aa1e7d77-822d-4376-9e07-1343686cf029/0ff50683-6080-4003-af9d-c120d7ae169b` |
| Distribution | Sharing with anyone · Company/Department `개인` · support `warpies@gmail.com` · privacy `PRIVACY.md` · terms `TERMS.md` · stores personal data: **Yes** (Atlassian account IDs in the audit trail) |

Verified on the demo site: classify (HRM-03, due 2033-12-08) → legal hold → refused
`EARLY_DESTRUCTION` on destroy → refused `SCHEDULE_CONFLICT` on transfer → `RETAIN`
recorded with a comment on the issue (comment 84900) and a 5-entry verified audit
chain → register shows 2 records, 50% classified. Screenshots: `docs/live-*.png`.

Everything runs from this repository root, where `manifest.yml` lives.

## 0. Prerequisites

* **Node.js 20 or newer** (`node --version`). The Forge CLI is a Node program.
* An **Atlassian account** with a site where you can install apps (a free
  developer site is fine: https://developer.atlassian.com/cloud/).
* **Rovo activated** on the site if you want to test the MCP tools inside Rovo
  (site → Settings → Rovo). The Jira panel and register work without Rovo.

## 1. Install the Forge CLI

```bash
npm install -g @forge/cli@latest
forge --version        # expect 13.x or newer
```

## 2. Install dependencies

```bash
npm install            # @forge/api, @forge/bridge, @forge/kvs, @forge/react, @forge/resolver, react
```

## 3. Log in

```bash
forge login
```

A browser window opens. Sign in with the Atlassian account that owns the site.
`forge login` stores a token locally; no token is stored in this repository.

## 4. Register the app (first time only)

```bash
forge register
```

Choose a name (suggested: `provenance-records`) and confirm. The CLI creates the
app on the Atlassian developer platform and **writes the real `app.id` into
`manifest.yml`**, replacing the placeholder
`ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000`.

Verify:

```bash
grep "id:" manifest.yml      # must show your own ari:cloud:ecosystem::app/<uuid>
```

## 5. Deploy and install

```bash
forge deploy
forge install          # select Jira, then enter your site, e.g. yourco.atlassian.net
```

`forge deploy` bundles `src/` (UI Kit JSX included) and validates the manifest. If
it stops on a manifest error, run `python3 scripts/validate_manifest.py` for the
same checks locally with clearer messages, and `forge lint` for Atlassian's own
linter.

Optional — deploy to a staging environment first:

```bash
forge deploy -e staging
forge install -e staging
```

## 6. Produce the installation link

`forge share` no longer exists (Forge CLI 16). The judge installation link is
generated in the developer console:

1. https://developer.atlassian.com/console/myapps/<appId>/manage/distribution
   (`<appId>` is the `app.id` UUID in `manifest.yml`).
2. **Edit** → distribution status **Sharing with anyone** → fill Company/Department,
   Customer support contact, Privacy policy and Terms of service (this repository's
   `PRIVACY.md` and `TERMS.md` are used) and the personal-data declaration → **Save changes**.
3. Tick **Jira** under the Atlassian apps the app may be installed on.

The page then shows the link, of the form
`https://developer.atlassian.com/console/install/<appId>?signature=...&product=jira`.
Anyone with the link who is a Jira admin can install the app on their own site —
this is the link the Codegeist rules require. It always installs the latest
production deployment, so redeploying does not invalidate it.

## 7. Enable external MCP exposure (for the MCP bonus demo)

1. In Atlassian Administration: **Apps → Sites → <your site> → Connected apps**.
2. Find **Provenance Records MCP** and turn on the tools you want to expose.
3. Connect an MCP client to:

```
https://mcp.atlassian.com/forge/<uuid from app.id>
```

OAuth 2.1 consent appears; choose the site and approve the scopes.

Inside Jira you do not need this step: custom agents in Rovo Studio can use the
tools directly (Add tools → Connected apps → Provenance Records MCP).

## 8. Marketplace listing (optional bonus)

1. `forge deploy` at least once (needed for the listing snapshot).
2. In the developer console (https://developer.atlassian.com/console/myapps/),
   open the app → **Marketplace** → **Create listing**.
3. Suggested listing copy: the *What it does* section of `docs/SUBMISSION.md`.
   Category: *Jira → Compliance & reporting* (or *Records management* if offered).
   Pricing: free.
4. Submit for review and keep the **review ticket link** — that link satisfies the
   "Best Marketplace published app" bonus even before approval.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `forge: command not found` | The npm global bin directory is not on `PATH`. Run `npm bin -g`, add it to `PATH`, or use `npx @forge/cli`. |
| `Not logged in` after a while | `forge login` again. |
| `Manifest validation failed: app.id` | `forge register` was not run, or the placeholder id was not replaced. |
| `function handler property ... cannot find associated file` | Function handlers are resolved relative to `src/`, not the repository root: write `resolvers/index.handler`, not `src/resolvers/index.handler`. |
| `The function key exceeds 23 characters` | Forge function keys are limited to 23 characters; shorten the key and every action that references it. |
| `out_namespaceObject is not a constructor` | A CommonJS package imported with a default import (`@forge/resolver`); unwrap it (`const Resolver = imported?.default ?? imported`). |
| `No demo site found` | `forge site provision` creates a free Jira+Confluence development site, then `forge install --demo-site`. |
| Rovo panel shows no tools | Rovo is not activated on the site, or the agent has no tools added. |
| `403` when the app comments on an issue | The installer declined `write:jira-work`; reinstall and approve all scopes. |
| `LEGAL_HOLD` on a record nobody held | A hold from an earlier test is still active: open the panel and **Release hold** (a reason is required by the MCP tool, not by the panel button). |
| The register is empty | No issue has been classified since install; app storage is per installation. |

## Uninstall

```bash
forge uninstall
```

This removes the app and its stored records from the site (dispose of exports
first if you were testing with real data).

## Release commands cheat sheet

```bash
forge deploy              # production
forge deploy -e staging   # staging
forge install            # install on a site (production)
forge install --upgrade  # upgrade an existing installation
forge logs               # tail function logs
forge lint               # Atlassian's own linter
forge uninstall          # remove from a site
```
