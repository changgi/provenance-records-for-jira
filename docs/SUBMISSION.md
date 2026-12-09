# Devpost submission — Provenance for Jira

Everything below is written to be pasted into the Codegeist 2026 submission form.
Submission materials must be in English (rules §Submission Requirements), which
these are. The demonstration video is published:
**https://youtu.be/zlbYiRG3Puk** (3:07, English narration and captions, public).
The installation link is live and installs the latest deployed version
(`forge deploy`, production).

---

## Project name

**Provenance for Jira**

## Elevator pitch (one line)

Classify Jira issues as records, apply cited retention rules, block what the law
forbids, and leave a tamper-evident trail of every disposition decision.

## Category

**Apps for Specialized Industries** — records management, public sector, regulated
industries (finance, healthcare, legal, manufacturing), where "how long do we keep
this, and can we destroy it?" is not a preference but a legal obligation.

## Bonus prizes entered

1. **Best app with Atlassian MCP** — the app exposes nine tools through the
   `rovo:mcp` module; the same tools are declared as reusable `action` modules and
   a `rovo:skill`, and are reachable from third-party MCP clients at
   `https://mcp.atlassian.com/forge/<appId>` once a site admin enables exposure.
2. **Best Agents** — a packaged `rovo:skill` (*records-disposition-review*) plus a
   ready-to-use `rovo:agent` (*Records Steward*) that orchestrates the actions,
   with guardrails written into both the agent prompt and the tool code.
3. **Best Marketplace published app** — submitted for Marketplace review; the
   listing/review ticket link will be added when issued.

---

## Inspiration

Records management is the part of "shipping with confidence" that nobody ships
with. A public body, a bank or a hospital must keep some work for 7, 15 or 50
years, transfer the permanent series to an archive, and destroy the rest on
schedule — and prove it did. Today that proof lives in spreadsheets, a PDF
schedule and one person's memory.

Meanwhile the work itself already lives in Jira. The issue *is* the record of the
decision: the complaint, the incident, the grant assessment, the procurement. But
Jira has no idea it is holding a legal record, no idea when it may be destroyed,
and no idea that a litigation hold has frozen disposal. We wanted the retention
decision to happen where the work happens — and to be as verifiable as a ledger.

## What it does

**In the issue panel** — one click classifies the issue against the organisation's
functional retention schedule and shows the series, the retention rule, the
citations and *the terms that matched*, with a confidence. Then it computes the
disposition: the due date from the schedule's trigger (closure, expiry,
separation, finalisation) and the issue's own resolution date; the state (Active,
Due soon, Due, On hold, Permanent, Needs a date); the days remaining; the next
required step.

**Decisions are guarded, not just logged.** `transfer`, `destroy`, `review` and
`retain` are recorded with a rationale. The app refuses what must not happen:

* `LEGAL_HOLD` — a hold is in force, so disposition is suspended;
* `SCHEDULE_CONFLICT` — the schedule says **transfer**, not destroy (override only
  with a records officer's rationale, which is recorded as an override);
* `EARLY_DESTRUCTION` — the retention period has not ended;
* `NOT_CLASSIFIED` — nothing is destroyed before it has a series.

An accepted decision writes a Jira comment citing the rule and the audit head,
appends to a hash-chained trail, and returns the record file.

**Legal holds** freeze a record with a matter reference and review date, and block
disposal until released — with the whole hold history kept.

**The register** (global page) gives coverage (how much of the tracked work is
classified at all), due now / due soon, holds, a function-level breakdown and an
audit-break count.

**Bring your own schedule.** An installer pastes their retention schedule as JSON;
it is validated entry by entry (missing fields, duplicate codes, invalid
disposition) and stored per site. The bundled DemoGov schedule (26 series) exists
so a judge can test everything without an external service.

**Ask Rovo instead.** The nine operations are MCP tools through `rovo:mcp`, so a
Records Steward agent — or Claude, Cursor or any MCP client — can run the same
review conversationally, with the same refusals.

## How we built it

**Forge, UI Kit, and an engine that has no opinions it cannot cite.**

* The engine (`src/core`) is plain, dependency-free JavaScript: a schedule index
  with document-frequency weighting, a keyword/evidence classifier that returns
  candidates *and* the evidence, retention-period arithmetic that clamps
  anniversaries to month ends, a disposition state machine, and a hash-chained
  audit log built on a from-scratch SHA-256 so the chain can be verified anywhere.
* The service layer (`src/service`) is shared by the UI resolvers and the MCP tool
  handlers, so a decision taken by a person in the panel and one taken by an agent
  go through identical guardrails and write identical audit entries.
* Storage is `@forge/kvs` only — records, audit trails, a denormalised register
  index in 100-row chunks, settings and the imported schedule. No external
  database, no egress, nothing to configure.
* The panel and register are UI Kit (`render: native`), so they inherit Atlassian's
  design system in any theme.
* The manifest declares `rovo:mcp` (nine tools), `action` modules reused by the
  agent and the MCP server, `rovo:skill` with a SKILL.md playbook, `rovo:agent`,
  and `app.rovo` discovery metadata ahead of its 2027-01-05 requirement.

## Challenges

* **"How do you know?" is the whole product.** An LLM that answers "keep it 7
  years" is worse than useless in a records office. We inverted the design: the
  deterministic engine owns every fact, the model (Rovo) is only allowed to explain
  what the tools returned — and when the evidence is thin, the app answers
  `UNCLASSIFIED` and asks a human. Writing that into the skill and the agent prompt
  was the most important design decision.
* **Dates that hold up.** Retention triggers differ (closure, expiry, separation,
  finalisation, supersession), Jira gives you `resolutiondate`, and the Forge
  runtime is UTC. A record due on the 9th must fall due on the 9th in the site's
  time zone, and 29 February + 1 year must clamp to 28 February. We made the
  anchor date explicit (`AWAITING_ANCHOR` if it is missing rather than assuming
  today) and tested the edges.
* **Making an audit trail verifiable by a stranger.** Hash chains are easy to
  claim and easy to fake if the verifier is the same code that wrote it. Keeping
  the chain simple (sorted-key canonical JSON, explicit previous hash, sequence
  numbers) means an auditor or an agent can recompute it independently — and the
  tampering test proves the detection works.
* **MCP tools that a judge can actually see.** An MCP-only app is invisible until
  someone builds an agent. We shipped the panel and register first so the product
  is visible in 30 seconds, then exposed the same operations to Rovo.

## Accomplishments we are proud of

* Seventeen tests, including end-to-end flows through the real service, tool and
  storage layers against a mock Forge API: classify → review → hold → refused
  destruction → release → recorded decision → Jira comment → verified chain, plus
  a tampering test that breaks the chain exactly where it was edited.
* Refusals that read like a records officer wrote them, with the rule quoted.
* One engine, four surfaces (panel, register, agent, MCP client) with no duplicated
  business logic.
* A schedule that can be replaced without a redeploy, validated on import.

## What we learned

That "AI for regulated work" is mostly a discipline of refusing: the value is not
in generating an answer, it is in being able to say *which rule, which date, who
decided, and here is the hash*. And that Atlassian's `rovo:mcp` module is a
surprisingly clean way to let one deterministic engine speak both to a UI and to
any agent.

## What's next

* Connectors for the real schedules in use (Korean 공공기록물 관리 기준표, NARA GRS,
  state schedules) as importable presets, plus Confluence page records.
* A destruction *batch*: propose a quarter's disposal list, require a second
  approver, and produce a signed disposal certificate.
* Teamwork Graph integration so a record's related work items, pages and people can
  be pulled into the file automatically.
* Export the audit chain as a signed evidence pack for regulators.

## Built with

`Atlassian Forge` · `Forge UI Kit (@forge/react)` · `rovo:mcp` · `rovo:skill` ·
`rovo:agent` · `@forge/kvs` · `@forge/api` (Jira REST v3) · `Node.js 24` ·
JavaScript (ESM) · SHA-256 (from scratch) · no external services

---

## How the project meets the technology requirement

The project is a Forge app (`manifest.yml` declares `app.id`, runtime
`nodejs24.x`) that integrates with **Jira** through four module families:

| Requirement | Where |
| --- | --- |
| Built on Forge | `manifest.yml`, `src/**`, deployed with `forge deploy` |
| Integrates with an Atlassian product | `jira:issuePanel` (reads the issue via Jira REST v3, writes the decision comment), `jira:globalPage` |
| Uses the Atlassian MCP server | `rovo:mcp` module exposing nine actions as tools |
| Extends Rovo | `rovo:agent` (Records Steward), `rovo:skill` (`records-disposition-review`), `action` modules reusable by other agents |
| Judge-testable | Installation link + a five-minute test script (docs/JUDGE-TEST-GUIDE.md) |

## Testing instructions (short form for the judges)

1. Open the installation link above and install the app on your Jira site (no
   configuration needed; the DemoGov schedule ships with the app).
2. Open any issue, click **Provenance Records** in the panel menu, press
   **Classify this issue**. You now see a series, a retention rule, a due date and
   the citations.
3. Press **Place hold**, then try **Destroy**: the app refuses with `LEGAL_HOLD`.
   Release the hold, then record **Transfer**: a comment appears on the issue with
   the rule and the audit hash.
4. Open **Apps → Records register** to see coverage, due items and holds.
5. Optional, for the MCP bonus: in Rovo, create an agent and add the tools from
   **Provenance Records MCP**, or connect any MCP client to
   `https://mcp.atlassian.com/forge/<appId>`.

Full walkthrough with expected results: [JUDGE-TEST-GUIDE.md](JUDGE-TEST-GUIDE.md).

## Submission checklist

- [x] Forge app, `manifest.yml`, at least one Forge module
- [x] Installs from an installation link (generated by `forge share`)
- [x] Nine MCP tools via `rovo:mcp` + `app.rovo` metadata
- [x] Agent, skill and reusable actions (Best Agents bonus write-up:
      [BONUS-WRITEUPS.md](BONUS-WRITEUPS.md))
- [x] Text description (this document), technology explanation, category and
      bonuses selected
- [x] Installation link: https://developer.atlassian.com/console/install/aa1e7d77-822d-4376-9e07-1343686cf029?signature=AYABeEpoovu0mVjUu7SsaS3DmpEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB3HadLqxYiIMfCGp6%2F%2Fed2QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKKx6FhSqxOnb9%2FvyAIBEIA7TmEcMs1DoK%2BOZHgr7d7FI4TEU7jODZA6Pr7kDhS34fZ381CYOqTXRC99%2FdFfEtDx6uwjv6uJl7rOvMYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHXU7HytocmvZHYSAM3iovyAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMTy9yY1o%2BKZaDPAfkAgEQgDvXGICy3OVFrwK0rO0HKWz3oUa6N9UUvJXGX%2F3cPRJghRDfU2caMaGTErVizJ1%2F68s%2FnsmLvQMdOUmEOAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASvhLn2%2Bnl5DuYpevUThhGYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAylHfSADY8ytSxwzHICARCAO1oaluZmS9l2p1X1o9qli5%2FLdMLJIW3PowOeUreqlOslYK8UkB8hNtH79i73LonJeztVXoF%2BYXihE3HRAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKORQyNY%2BCkd24Ep6%2BjbO3D%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJHysKQtNonnp0757tWus5CsSvfaucqve2ZSoOUAEy1boexCUNHLC5bXj02qyTdBsti2J5rDqpRoCrVR5duTbn0UBs%3D&product=jira
- [x] Demonstration video (< 5 minutes, public on YouTube):
      https://youtu.be/zlbYiRG3Puk (3:07)
- [ ] Marketplace listing / review ticket (optional bonus)
