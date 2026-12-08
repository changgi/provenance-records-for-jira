# Judge test guide — five minutes, no setup

The app ships with a demonstration retention schedule (26 series, "DemoGov"), so
nothing needs configuring before you test it. Everything below happens in your own
Jira site.

> **What "records" means here.** Any issue can be a record: a complaint, an
> incident, a grant assessment, a procurement, board minutes. The app decides
> which *series* it belongs to, how long that series must be kept, and what must
> happen at the end of that period.

## 1. Install (30 seconds)

1. Open the installation link from the submission page.
2. Choose your Jira site and press **Install**. Approve the requested scopes:
   `read:jira-work`, `write:jira-work` (to read the issue and write the decision
   comment) and `storage:app` (to keep records and audit trails in the app's own
   storage). The app makes **no external network calls**.

## 2. Classify an issue (1 minute)

1. Create (or pick) an issue whose summary describes real work, for example:
   *"Vendor contract renewal and tender evaluation for the grants portal"* — then
   resolve it with a resolution date in the past (e.g. 2019-01-01).
2. On the issue, open the **•••** menu → **Provenance Records**.
3. Press **Classify this issue**.

**Expected:** series `FIN-01 Procurement contract file`, retention *10 years from
expiry*, disposition *transfer*, a **due date** computed from the resolution date,
state **Due** if the date has passed, and the citations (`DemoGov FRS v1.0 ·
FIN-01`, `ISO 15489-1:2016`). Under **Evidence** you see the matched terms
(`contract`, `vendor`, `tender`, `procurement`) and a confidence.

**Try a weak one:** an issue called *"Badge artwork for the offsite"* classifies as
**Unclassified** with candidates offered and no retention period invented. That is
the intended behaviour: the app does not guess when the evidence is thin.

## 3. The guardrail everyone asks about (2 minutes)

1. Press **Place hold**, enter a reason such as `Litigation 2026-118`.
2. The state becomes **On hold** and the disposition banner says disposal is
   suspended.
3. Press **Destroy**, write any rationale, press **Record destroy**.

**Expected:** refusal — `LEGAL_HOLD: A legal hold is in force. Release it before
recording a disposition.` No comment is written, no audit entry claims a decision.

4. Press **Release hold**, then **Destroy** again.

**Expected for a `transfer` series:** refusal — `SCHEDULE_CONFLICT: The schedule
requires transfer for FIN-01, not destruction.` (A records officer who genuinely
needs to destroy it can pass `override: true` with a rationale of 20+ characters
through the MCP tool `record-disposition-decision`; the override is recorded as
such in the audit chain.)

5. Press **Transfer**, write a rationale, press **Record transfer**.

**Expected:** a Jira comment appears on the issue quoting the series, the retention
rule, the due date, the rationale, the audit head hash and who recorded it. The
panel's audit counter increases and still reads **verified**.

## 4. The register (1 minute)

Open **Apps → Records register**:

* **Records tracked / % classified** — coverage across everything the app has seen;
* **Due now / Due ≤ 90 days / On legal hold** — the operational queue;
* **By function** — where records volume sits;
* each row carries its state and, when relevant, `HOLD`.

Repeat step 2–3 on two or three issues (a board minutes issue stays **Permanent**;
a purchase order becomes **Due**) to see the register build up.

## 5. The MCP side (optional, 2 minutes)

**Inside Atlassian (Rovo):** Rovo must be activated on the site. In Rovo Studio,
create an agent, **Add tools → Connected apps → Provenance Records MCP**, and add
`classify-record`, `disposition-review` and `records-compliance-register`. Ask:
*"Which records are due for disposition this quarter, and why?"* — the agent must
answer with series codes and dates that come from the tools.

The app also ships a ready **Records Steward** agent and the
`records-disposition-review` skill, which encode the refusal rules.

**From any MCP client:** a site admin enables external exposure under
*Apps → Sites → your site → Connected apps → Provenance Records MCP*, then connects
`https://mcp.atlassian.com/forge/<appId>` (the app id is the UUID in `app.id` in
`manifest.yml`). OAuth consent lists the site and the nine tools.

## Reset

Release any hold, then classify again. To start clean, uninstall and reinstall the
app — app storage is per installation and is removed with it.

## What to look for (the five judging criteria)

| Criterion | What to check |
| --- | --- |
| Technological implementation | Deterministic engine, identical guardrails for UI and MCP, hash-chained audit trail verifiable outside the app, `@forge/kvs` only, scheduled 2027 metadata already in the manifest |
| Design | The panel answers "what is this, how long, when, on what basis, what next" without a manual; refusals explain themselves; the register reads as an operational queue |
| Potential impact | Coverage and due queues for public bodies and regulated industries; every decision defensible to an auditor |
| Innovation / idea | Refusal as a feature: no retention period without a citation, no destruction under hold, no silent disposals |
| Presentation | Five-minute walkthrough in `docs/DEMO-SCRIPT.md`; the static preview in `preview/provenance-preview.html` shows the same values for the sample records |
