# Bonus prize write-ups

## Best app with Atlassian MCP

**Claim:** the app exposes nine tools through the Atlassian MCP server using the
`rovo:mcp` module, and declares `app.rovo` discovery metadata ahead of the
2027-01-05 requirement.

| Tool (action key) | Verb | What it does |
| --- | --- | --- |
| `search-retention-schedule` | GET | Search the schedule by keyword; returns series, retention, disposition, citation |
| `classify-record` | GET | Classify an issue or text; returns series, evidence terms, confidence, alternatives, and optionally saves it |
| `disposition-review` | GET | State, due date, days remaining, hold, next step |
| `record-disposition-decision` | CREATE | Record transfer/destroy/review/retain, guarded, with a Jira comment and audit entry |
| `place-legal-hold` | CREATE | Freeze disposal with a matter reference and review date |
| `release-legal-hold` | UPDATE | Release with a reason, keeping the history |
| `get-record-file` | GET | Full record file + verified audit chain + head hash |
| `records-compliance-register` | GET | Coverage, due queues, holds, function breakdown |
| `explain-retention-rule` | GET | Explain a series code: scope, period, trigger, disposition, citation |

`app.rovo`:
```yaml
rovo:
  tag: proven
  description: Classify Jira issues as records, apply cited retention rules, log decisions.
  keywords: [retention, disposition, legal-hold, records]
```

**Why it is a good MCP citizen, not just a wrapped REST call:**

* Tool descriptions are written for an agent's decision: they say *when* to use the
  tool, not only what it returns ("Use this when someone asks what the retention
  rule is for a kind of record").
* Each tool returns readable text for the model **and** a compact JSON block for
  anything that parses it, so the same result serves a chat answer and an automated
  workflow.
* Safety travels with the tool: destruction is refused under hold or schedule
  conflict even when an agent calls it directly, and overrides require a rationale.
* No egress: the tools touch Jira and the app's own storage only, so exposing them
  to a third-party client adds no new data path.

**Verification:** `python3 scripts/validate_manifest.py` checks that every
`rovo:mcp` tool names a real action, the MCP name is ≤ 30 characters, there are ≤ 50
tools, and the `app.rovo` limits (tag ≤ 8, description ≤ 100, keywords ≤ 50 in
total) hold.

**For the judge:** in Rovo Studio, add tools from *Connected apps → Provenance
Records MCP*; from outside Atlassian, connect an MCP client to
`https://mcp.atlassian.com/forge/<appId>` after a site admin enables exposure.

---

## Best Agents

**Claim:** the app ships a `rovo:agent`, a `rovo:skill` and reusable `action`
modules that other agents can invoke as tools.

**The agent — Records Steward.** Its prompt is a policy, not a persona:

1. never state a retention period that did not come from a tool result;
2. quote the series code and the citation;
3. if a tool answers UNCLASSIFIED, say so and ask the person to choose;
4. never record destroy under an active hold, and warn when the schedule requires
   transfer;
5. after recording, report the due date, the comment written and the audit head.

**The skill — `records-disposition-review`.** A packaged six-step playbook
(identify → review the clock → check holds → place holds when the facts require it
→ record the decision → hand back the evidence) plus the rules that never bend and
an example of the answer shape. Skills let the agent load the workflow only when a
retention question arrives, instead of carrying it in every conversation.

**Reusable actions.** All nine operations are `action` modules, so an organisation's
own agent (or an automation rule) can call `disposition-review` or
`records-compliance-register` without going through the panel. Actions declare
inputs, types and an `actionVerb`, so Rovo knows a `CREATE` action has effects.

**Guardrails at two levels.** The prompt tells the agent to refuse; the tool code
makes refusal real. A disobedient model still cannot destroy a held record.

---

## Best Marketplace published app

Planned as a free listing under *Jira → Compliance & reporting*. Submission steps
and listing copy are in `docs/DEPLOY.md` §8. The bonus is satisfied by the
**Marketplace review ticket link** even before approval; the link will be added to
the submission when issued.

---

## Not claimed: Best apps with Teamwork Graph integration

The app does not read from or write to the Teamwork Graph. It is on the roadmap
(pull related work items, pages and people into a record file automatically), but
we would rather not claim a bonus we have not built. Everything above is
implemented in this repository.
