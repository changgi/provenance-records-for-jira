# Deploying Provenance for Jira

> 창기님용 요약: 아래 1~6단계만 하시면 됩니다. `forge register`가 `manifest.yml`의
> `app.id`를 자동으로 채우고, `forge deploy` → `forge install` → `forge share` 순서로
> 심사관용 설치 링크가 나옵니다. 3번에서 브라우저 로그인 창이 뜨면 Atlassian 계정으로
> 로그인해 주세요. 각 단계 결과(특히 설치 링크와 app id)를 알려주시면 제출문에 채워
> 넣겠습니다.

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

## 6. Produce the judge installation link

```bash
forge share
```

This prints a link of the form
`https://developer.atlassian.com/console/install/<appId>?...`. Anyone with the link
who is a Jira admin can install the app on their own site — this is the link the
Codegeist rules require ("start sharing your app"). Paste it into the submission
form in place of `<INSTALLATION_LINK>` in `docs/SUBMISSION.md`.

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
forge share              # generate/refresh the installation link
forge logs               # tail function logs
forge lint               # Atlassian's own linter
forge uninstall          # remove from a site
```
