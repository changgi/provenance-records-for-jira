# Verification — what is proven, and what is not

This file records exactly what was executed, with results, so nobody has to take
"it works" on trust. Everything was run on Node 22.14.0 (the Forge runtime targets
Node 24; the code uses only stable APIs that exist in both).

## What was executed

| Check | Command | Result |
| --- | --- | --- |
| Engine + end-to-end tests | `node tests/setup-mocks.mjs && node --test tests/*.test.js` | **16 / 16 pass** (saved in `docs/test-output.tap`) |
| Manifest rules | `python3 scripts/validate_manifest.py` | `manifest ok — 9 action, 1 jira:globalPage, 1 jira:issuePanel, 1 rovo:agent, 1 rovo:mcp, 1 rovo:skill` (saved in `docs/manifest-check.txt`) |
| JSX / ESM syntax | `esbuild <file> --loader=jsx --jsx=automatic` | all 4 entry points and 13 modules parse |
| Bundling | `esbuild <entry> --bundle --external:@forge/* --external:react` | `src/resolvers/index.js` 66.8 KB, `src/tools/index.js` 71.1 KB, `ui/panel.jsx`, `ui/register.jsx` — every relative import resolves |
| UI component and prop names | checked against `@forge/react@12.6.1` and `@atlaskit/forge-react-types` type definitions | all components and props used exist (`Button` has no `isLoading` — removed; `Tag` takes `text` — fixed; `Lozenge` appearance `information` — fixed) |
| Forge package APIs | checked against `@forge/api@8.6.0`, `@forge/resolver@2.0.2` type definitions | `route` template, `api.asApp()/asUser().requestJira`, `Resolver#define/#getDefinitions` all present; `storage` was removed from `@forge/api` in 8.x, so the app uses **`@forge/kvs`** |
| Preview build | `node scripts/build-preview.mjs` | `preview/provenance-preview.html` (63 KB, 7 records) rendered from real engine output |

## What the 16 tests cover

Engine (`tests/engine.test.js`, 12):

1. SHA-256 matches the FIPS vectors (`abc`, empty string).
2. Period parsing and anniversary arithmetic, including 29 Feb → 28 Feb clamp and
   month-end clamp; day arithmetic.
3. Classification returns the right series for six realistic texts (procurement,
   training, board minutes, security incident, grant assessment, grievance).
4. Thin evidence is refused: unrelated text → no candidates; a lone "grant" →
   UNCLASSIFIED with candidates still offered.
5. Disposition states: awaiting anchor, active, due soon, due (with overdue days),
   permanent.
6. A legal hold forces ON_HOLD even when the period has long expired.
7. Decision guardrails: hold blocks destruction; schedule conflict detected;
   compliant transfer allowed.
8. Audit chain verifies; editing entry 2 breaks verification at sequence 2.
9. Record file joins series, disposition, hold, audit; comment ADF built.
10. Register totals: coverage %, due, hold, urgency ordering.
11. Schedule import validation rejects missing fields, duplicates and bad
    dispositions.
12. Schedule search returns FIN-02 for "purchase order invoice payment".

End to end (`tests/integration.test.js`, 4) — through `src/tools` → `src/service` →
`src/store` against an in-memory `@forge/api`/`@forge/kvs` double:

13. classify → review → hold → **refused destroy (LEGAL_HOLD)** → review shows
    On hold → release → transfer recorded → **exactly one Jira comment** containing
    the series code → `get-record-file` reports the chain verified → the stored
    chain is `[classify, legal-hold-placed, legal-hold-released, decision:transfer,
    comment-written]` → tampering with the stored entry is detected.
14. Destroy on a `transfer` series is refused (SCHEDULE_CONFLICT) and writes **no**
    comment; an override with a short rationale is refused; an override with an
    authorised rationale is accepted and marked `overridden: true`.
15. Unclassified text never receives a retention period; a decision on it is
    refused with NOT_CLASSIFIED; the review says Unclassified.
16. Register totals across three issues (coverage 67 %, 1 due, 1 permanent), state
    filter, `explain-retention-rule` hit and miss, schedule search.

## What is **not** verified here

| Not verified | Why | What closes it |
| --- | --- | --- |
| `forge deploy` / `forge install` | Needs an authenticated Atlassian account and a site; the CLI's OAuth login cannot be completed in this environment. | `docs/DEPLOY.md` steps 3–5 on the owner's machine |
| Rendering of the panel and register in real Jira | UI Kit renders inside the Atlassian page; no site was available. Component names and props were checked against the shipped type definitions. | Open the panel after install; the preview page shows the same data shape |
| `rovo:mcp` tool invocation from Rovo Studio and from an external MCP client | Requires a site with Rovo activated and (for external clients) a site admin toggle. | `docs/JUDGE-TEST-GUIDE.md` §5 |
| `forge lint` | Same CLI/login dependency. | `forge lint` after login; `scripts/validate_manifest.py` covers the structural rules today |
| Marketplace listing | Requires the developer console. | `docs/DEPLOY.md` §8 |

Nothing in this repository claims those five as done.

## Known limits, deliberately

* The bundled schedule is **synthetic demonstration data** (DemoGov, 26 series). It
  is not any real organisation's schedule; installers import their own.
* The classifier is keyword/evidence based, so unusual vocabulary can miss a
  series. The design answer is `UNCLASSIFIED` plus candidate series, not a guess.
* The audit trail per record is capped at 500 entries; past that the app refuses to
  append and asks for an export rather than silently dropping history.
* The register reads from the app's own record store, so issues never classified do
  not appear. That is intentional (the app cannot see what it was never shown), and
  it is why coverage is reported as a percentage of *tracked* records.

## Reproduce

```bash
node --version                  # 20+
node tests/setup-mocks.mjs
node --test tests/*.test.js     # 16/16
python3 scripts/validate_manifest.py
node scripts/build-preview.mjs
open preview/provenance-preview.html
```
