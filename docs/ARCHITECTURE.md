# Architecture

## One engine, four surfaces

```
                    ┌─────────────────────────────┐
   Jira issue ─────▶ │  src/core (deterministic)    │
   (REST v3)         │  schedule index              │
                     │  classifier  (evidence)      │
                     │  disposition (date math)     │
                     │  guardrails  (refusals)      │
                     │  audit chain (SHA-256)       │
                     └──────────────┬──────────────┘
                                    │
                     ┌──────────────┴───────────────┐
                     │  src/service (orchestration) │
                     │  classify / review / decide  │
                     │  hold / register / import    │
                     └──┬─────────┬─────────┬───────┘
                        │         │         │
              ┌─────────▼──┐ ┌────▼─────┐ ┌─▼──────────────┐
              │ resolvers  │ │ tools    │ │ skills/agent   │
              │ panel,     │ │ 9 MCP    │ │ prompt + SKILL │
              │ register   │ │ tools    │ │ (declarative)  │
              └─────────┬──┘ └────┬─────┘ └────────────────┘
                        │         │
                   UI Kit     rovo:mcp / action
                        │         │
                  ┌─────▼─────────▼──────┐
                  │ @forge/kvs storage   │
                  │ rec# aud# idx# cfg#  │
                  └──────────────────────┘
```

Nothing in `core` imports Forge, Jira or React, which is why the engine is testable
on plain Node and the preview page can be generated from the same code.

## Module map

| Module | Key | Purpose |
| --- | --- | --- |
| `jira:issuePanel` | `provenance-issue-panel` | Record panel on an issue (UI Kit, `render: native`) |
| `jira:globalPage` | `provenance-records-register` | Records register + schedule import |
| `rovo:mcp` | `provenance-records-mcp` | Nine tools for Rovo Studio agents and MCP clients |
| `action` | 9 keys | The same tools, reusable by any Rovo agent or automation |
| `rovo:skill` | `records-disposition-review` | Playbook: order of work and non-negotiable rules |
| `rovo:agent` | `records-steward` | Ready agent: tools + skill + refusal rules in the prompt |
| `app.rovo` | — | Discovery metadata (tag `proven`), required from 2027-01-05 |

## Data model (Forge KVS)

| Key | Value | Notes |
| --- | --- | --- |
| `rec#<issueKey>` | classification, `closedOn`, hold, `decided`, review window | one per tracked issue |
| `aud#<issueKey>` | array of hash-chained entries | capped at 500 entries; the app refuses to append beyond that and asks for an export |
| `idx#records#<n>` | 100 register rows per chunk | denormalised so the register needs 1–3 reads, not one per issue |
| `cfg#site` | settings: time zone, review window, jurisdiction | editable from the register/API |
| `cfg#schedule` | imported organisation schedule | falls back to the bundled DemoGov schedule |

KVS limits respected: values stay far below the 240 KB per-key limit, writes are
one per action, and the read path for the register is bounded by the chunk count.

## The disposition algorithm

1. **Resolve the series** — `record.classification.code` → schedule entry.
2. **Resolve the anchor** — the trigger decides which date starts the clock:
   `closure → closedOn | resolutionDate`, `creation → createdOn`,
   `expiry → expiresOn | closedOn`, `separation`, `finalisation`, `superseded`.
   If the anchor is missing the answer is `AWAITING_ANCHOR`; the app never assumes
   today.
3. **Add the period** — years/months clamp to the end of the target month
   (29 Feb + 1 year = 28 Feb), no time-zone drift; "today" is computed in the
   site's time zone.
4. **Apply holds** — an active hold forces `ON_HOLD` regardless of the date.
5. **Classify the state** — `PERMANENT` (permanent series), `DUE` (past due date),
   `DUE_SOON` (within the review window, default 90 days), `ACTIVE`.
6. **Map the next action** — transfer / destroy / review / retain from the entry's
   `disposition`.

## Guardrails (enforced in code, surfaced in the tool text)

| Condition | Result |
| --- | --- |
| No series | `NOT_CLASSIFIED` — nothing can be recorded |
| Active hold | `LEGAL_HOLD` |
| `destroy` on a `transfer` series (or `transfer` on a `destroy` series) | `SCHEDULE_CONFLICT` |
| `destroy` before the retention end | `EARLY_DESTRUCTION` |
| Override without a rationale ≥ 20 chars | refused |
| Override with a rationale | accepted **and recorded as an override** with the blocked reasons in the audit entry |

## Audit chain

```
prevHash = SHA-256(seq | at | actor | action | canonical(details) | previousHash)
```

* `canonical()` sorts object keys and is recursive, so an auditor can recompute a
  hash from the exported JSON without this code.
* `verifyChain()` checks sequence continuity, previous-hash linkage and each hash;
  it reports `brokenAt` with the sequence number.
* The SHA-256 implementation is dependency-free (`src/core/sha256.js`) and matches
  the FIPS vectors in the tests, so browsers, Node and the Forge runtime agree.

## Why no model in the decision path

* Regulators ask for the rule and the date, not a plausible sentence. Every fact
  the app states is either a schedule field or arithmetic on a Jira date.
* The classifier is a keyword/evidence model with document-frequency weighting,
  returning candidates, matched terms and a confidence; below the threshold the
  result is `UNCLASSIFIED`.
* Rovo is used where a model belongs: understanding the request, choosing tools,
  and explaining the result in the user's words. The skill and agent prompt both
  forbid stating a retention period that a tool did not return.

## Failure handling

* Jira read failure → the tool returns a refusal naming the status code; nothing
  is written.
* Comment write failure → the decision and audit entry are still recorded, and a
  `comment-failed` audit entry carries the error, so the record never claims a
  comment it did not write.
* Storage limits → the audit append is capped and the user is asked to export.
* Storage contamination → `verifyChain` marks the row (`auditBreaks` in the
  register) rather than hiding it.

## Security and privacy

* No external network calls; no `remotes`, no `egress` permissions in the manifest.
* Scopes requested: `read:jira-work`, `write:jira-work`, `storage:app` — the
  minimum needed to read an issue, write the decision comment and store records.
* The comment is written as the acting user when user context exists, falling back
  to the app identity for automations; the actor is recorded in the audit entry
  either way.
* Data stays in the site's Forge storage, inheriting the site's data residency.
* The app stores only what a decision needs: summary, dates, series, hold and
  decisions — not issue descriptions or attachments.

## Extension points

* **New schedule** — import JSON (validated) or replace `data/retention-schedule.json`
  and run `npm run build:data`.
* **New tool** — add an action + function to `manifest.yml`, a handler in
  `src/tools/index.js`, list it in `rovo:mcp` and in the agent's actions.
* **Confluence records** — the service layer is surface-agnostic; a `confluence:contentBylineItem`
  module can call the same `classify`/`review`/`decide` functions with a page id.
