# Provenance for Jira

[![verify](https://github.com/changgi/provenance-records-for-jira/actions/workflows/verify.yml/badge.svg)](https://github.com/changgi/provenance-records-for-jira/actions/workflows/verify.yml)

**Turn a Jira issue into a record you can defend.**

Every organisation is legally required to keep some work and destroy the rest on
schedule. In practice that decision lives in a spreadsheet, a PDF schedule and one
overworked records officer's memory — and when a regulator, an auditor or a court
asks *"why was this destroyed?"*, nobody can answer.

Provenance brings the decision to where the work already is. It classifies a Jira
issue against your retention schedule, computes the disposition from cited rules,
blocks the decisions that are forbidden (legal holds, early destruction), and
writes a tamper-evident trail of who decided what, on which rule, and when — into
the issue itself and into an audit chain anyone can verify.

**Demo video (3:07): https://youtu.be/zlbYiRG3Puk**

Built for **Codegeist 2026: Build with context. Ship with confidence.**
Category: **Apps for Specialized Industries**. Bonus entries: **Best app with
Atlassian MCP** (`rovo:mcp`), **Best Agents** (`rovo:agent` + `rovo:skill` +
reusable `action`s).

---

## What it does

| In Jira | What happens |
| --- | --- |
| **Issue panel → Classify** | The issue is matched against the functional retention schedule. You see the series, the retention rule, the confidence **and the terms that matched**. Thin evidence returns `UNCLASSIFIED` instead of a guess. |
| **Disposition review** | The app computes the due date from the schedule's trigger (closure, expiry, separation…) and the issue's own resolution date, then reports Active / Due soon / Due / On hold / Permanent — with days remaining and the next required step. |
| **Record decision** | `transfer`, `destroy`, `review` or `retain`, with a rationale. The decision is written as a Jira comment citing the rule, appended to a hash-chained audit trail, and refused outright when a legal hold is active or the schedule says otherwise. |
| **Legal hold** | Suspends every disposition and blocks destruction until it is released, with the matter reference and a review date recorded. |
| **Records register** (global page) | Coverage, due-now, due-soon, holds, function breakdown and an audit-break count — built from the app's own record store, so every number traces back to a chain. |
| **Bring your own schedule** | Paste your organisation's schedule as JSON on the register page; it is validated entry by entry and stored per site. |

## Ask Rovo instead

The same nine operations are exposed as MCP tools through the `rovo:mcp` module,
available to custom agents in Rovo Studio **and to any MCP-compatible client**
(`https://mcp.atlassian.com/forge/<appId>` after a site admin enables external
exposure):

`search-retention-schedule` · `classify-record` · `disposition-review` ·
`record-disposition-decision` · `place-legal-hold` · `release-legal-hold` ·
`get-record-file` · `records-compliance-register` · `explain-retention-rule`

They are also declared as reusable `action` modules, so other Rovo agents can
invoke them as tools, and the app ships a packaged `rovo:skill`
(`records-disposition-review`) plus a ready-made **Records Steward** agent.

Example, in Rovo:

> **User:** How long do we keep the grant assessment issues, and can we destroy the 2019 ones?
>
> **Records Steward:** GOV-318 is **HRM-03 Workplace grievance case file**
> (restricted), not a grant series — the classifier matched *grievance,
> investigation*. Retention is 7 years from closure; the issue closed 2019-08-01,
> so it fell due on **2026-08-01** (129 days ago). State: **Due**. No legal hold is
> active. Shall I record a destroy decision with your rationale, or place a hold?

## Why this is not another "AI says so" app

* **The model never invents a rule.** Classification is a transparent
  keyword/evidence model with document-frequency weighting; dispositions are
  date arithmetic. The same inputs always produce the same answer, and every
  branch is explainable to an auditor.
* **Refusal is a feature.** `UNCLASSIFIED`, `AWAITING_ANCHOR`, `SCHEDULE_CONFLICT`,
  `LEGAL_HOLD` and `EARLY_DESTRUCTION` are answers the app gives instead of doing
  something irreversible.
* **The trail is verifiable outside the app.** Each audit entry is
  `SHA-256(seq | at | actor | action | details | previousHash)`. Edit one earlier
  entry and every later hash breaks; `get-record-file` reports the exact entry.
  The hash function is a dependency-free implementation, so the chain can be
  re-verified in Node, in the browser or by an agent.

## Repository layout

```
manifest.yml                     Forge manifest (9 actions, rovo:mcp, rovo:skill, rovo:agent)
src/core/                        the engine: schedule index, classifier, disposition, audit chain, register
src/service/                     orchestration shared by the UI and the MCP tools
src/jira/                        Jira REST client (issue read, decision comment)
src/store/                       @forge/kvs layout (records, audit, register index, settings, schedule)
src/tools/                       the nine tool handlers bound to actions
src/resolvers/                   UI Kit resolvers for the panel and the register
src/ui/                          panel.jsx, register.jsx (UI Kit)
skills/records-disposition-review/SKILL.md   packaged Rovo skill
data/retention-schedule.json     source of the bundled sample schedule (26 series)
scripts/validate_manifest.py     manifest lint that runs in CI
scripts/build-data.mjs           generates src/core/schedule.data.js
scripts/build-preview.mjs        builds preview/provenance-preview.html
tests/                           17 tests: engine + end-to-end tool flows against a mock Forge API
docs/                            submission write-up, judge test guide, deploy, demo script, architecture
```

## Run it locally

```bash
node tests/setup-mocks.mjs      # tiny in-memory @forge/api + @forge/kvs doubles
npm test                        # 17/17
python3 scripts/validate_manifest.py
node scripts/build-preview.mjs  # then open preview/provenance-preview.html
```

The tests exercise the real code paths: classify → review → hold → blocked
destruction → release → recorded decision → Jira comment → audit verification,
including a tampering check.

## Gates (self-test · doc numbers)

`.github/workflows/verify.yml` runs the tests and manifest check, then two gate steps:

- Gate self-test — `python3 scripts/gate_selftest.py`: puts defects into the engine and checks that the gate (`node --test tests/engine.test.js tests/integration.test.js`) actually fails — 4 cases (clean + legal-hold guard removed · schedule-conflict guard removed · audit-chain tamper detection removed).
- Doc–code number sync — `python3 scripts/verify_doc_sync.py --gate`: checks README numbers against the repository — **17** tests · **26** series in `data/retention-schedule.json` · **9** Rovo/MCP tool actions in `manifest.yml`.

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md). Short version:

```bash
npm install -g @forge/cli
forge login
forge register            # writes app.id into manifest.yml
forge deploy
forge install             # choose Jira, then your site
forge share               # installation link for judges (docs/DEPLOY.md)
```

## A note on the bundled schedule

`data/retention-schedule.json` is **synthetic demonstration data** (DemoGov, 26
series) so that any judge can install the app and test it without an external
service or an account. It is modelled on how government functional retention
schedules are structured, but it is not the schedule of any real organisation.
Installers import their own schedule before relying on any output; the app
validates every imported entry and cites whatever the schedule says, never a
guess.

## Licence

MIT — see [LICENSE](LICENSE).
