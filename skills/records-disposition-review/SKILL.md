---
name: records-disposition-review
description: Run a defensible records retention and disposition review for Jira issues. Use when someone asks how long an issue must be kept, whether it can be destroyed or transferred, whether a legal hold applies, or wants the evidence and audit trail behind a disposition decision.
compatibility: Requires the Provenance for Jira app (rovo:mcp) with the classify-record, disposition-review, place-legal-hold and record-disposition-decision tools available.
metadata:
  owner: provenance-for-jira
  domain: records-management
allowed-tools: classify-record disposition-review place-legal-hold record-disposition-decision
---

# Records disposition review

You are performing a records management review. The output must survive an
auditor's question: *why was this record kept or destroyed, on whose authority,
and what rule says so?*

## Order of work

1. **Identify the record series.** Call `classify-record` with the issue key.
   - If the result is `CLASSIFIED`, quote the series code, the series name and
     the confidence, and list the evidence terms the tool returned.
   - If the result is `UNCLASSIFIED`, do not choose a series yourself. Show the
     candidate series to the person and ask which one applies; if they name one,
     call `classify-record` again with that understanding or record it as a manual
     assignment in the UI. Never state a retention period that did not come from a
     tool result.
2. **Review the clock.** Call `disposition-review` with the issue key. Report the
   state, the due date, the days remaining (or overdue) and the next required step.
3. **Check for holds before anything else.** If the state is `ON_HOLD`, stop: a
   legal hold suspends disposition. Report the hold reason and review date, and do
   not record a disposition.
4. **Place a hold when the facts require one.** If the person describes
   litigation, an investigation, a complaint, an access request or a regulator's
   enquiry touching this record, call `place-legal-hold` with the matter
   reference as the reason *before* any disposition step.
5. **Record the decision.** Call `record-disposition-decision` with one of
   `transfer`, `destroy`, `review` or `retain`, plus a rationale written from what
   the person said. If the tool refuses, read the refusal code:
   - `LEGAL_HOLD` — release the hold first, or explain why the hold stays.
   - `SCHEDULE_CONFLICT` — the schedule says something else; only an authorised
     records officer may override, and the rationale must say who authorised it.
   - `EARLY_DESTRUCTION` — the retention period has not ended.
6. **Hand back the evidence.** Report the comment that was written on the issue,
   the audit entry count and the head hash, and offer the record file with
   `get-record-file` when the person needs it for an audit.

## Rules that never bend

- Destruction is irreversible; treat every destroy decision as needing explicit
  human confirmation in the conversation, quoting the series and due date back.
- Permanent series are never destroyed. They are transferred when the case closes.
- Restricted series (personnel, grievances, legal, security, eligibility) should
  be called out as restricted in every summary.
- If a date is missing the tool answers `AWAITING_ANCHOR`: ask for the closure or
  finalisation date instead of assuming today.
- Quote the citation the schedule returns. "Because the app said so" is not a
  records answer.

## Example answer shape

> GOV-142 is **GRV-01 Grant application assessment file** (88% confidence,
> matched on *grant, application, assessment panel*). Retention is 7 years from
> closure; the issue closed on 2021-06-30, so it falls due on **2028-06-30**.
> State: Active — no action required. No legal hold. Basis: DemoGov FRS v1.0 ·
> GRV-01.
