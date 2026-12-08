# Five-minute demo video — script and shot list

Rules: **under five minutes**, public on YouTube, must show the project working,
English (voice or on-screen text). Judges are not required to watch past five
minutes, so the strongest 60 seconds go first.

Record at 1440p or 1080p, browser zoom ~110–125 %, no personal email or site
notices on screen. Prepare the site before recording:

* One resolved issue `GOV-207 "Vendor contract renewal and tender evaluation for
  the grants portal"` with resolution date in a past year.
* One unresolved issue `GOV-355 "Badge artwork for the offsite"`.
* One issue `GOV-301 "Board minutes and papers — December meeting"`.
* Nothing classified yet (uninstall/reinstall if needed) so the register fills up
  on camera.

---

## 0:00–0:22 — The problem

**Screen:** a spreadsheet of retention periods next to an empty Jira issue, then a
blank "why was this destroyed?" audit request.

**Narration:**
> Every organisation has to keep some records for seven, fifteen, fifty years, and
> destroy the rest on schedule. The work lives in Jira — but Jira doesn't know
> it's holding a legal record. So when an auditor asks "why was this destroyed?",
> the answer is one person's memory.

## 0:22–0:40 — The product

**Screen:** issue panel opening on `GOV-207` (empty state: *Unclassified record*).

**Narration:**
> This is Provenance for Jira. It turns an issue into a record you can defend:
> a cited retention rule, a computed disposition date, guardrails that refuse the
> irreversible mistakes, and a tamper-evident trail of every decision.

## 0:40–1:35 — Classify, with evidence

**Screen:** press **Classify this issue**. Zoom the result: series `FIN-01`,
retention *10 years from expiry*, due date, **Basis** line, **Evidence** line.

**Narration:**
> One click. It's a procurement contract file: ten years from the expiry of the
> agreement, disposition transfer. The due date comes from the issue's own
> resolution date. And here's what matters — it shows *why*: the terms it matched,
> a confidence, and the citation behind the rule. No model invented that retention
> period; it's a lookup, and the date is arithmetic.

**Screen:** switch to `GOV-355`, press **Classify**, show *Unclassified* with
candidates.

**Narration:**
> When the evidence is thin, it refuses to guess. Unclassified, candidates offered,
> no retention period invented. A records officer decides, not a language model.

## 1:35–3:05 — The guardrails

**Screen:** on `GOV-207` press **Place hold**, reason `Litigation 2026-118`.

**Narration:**
> A litigation hold arrives. The record now shows *On hold*: disposition is
> suspended.

**Screen:** press **Destroy**, type a rationale, **Record destroy**. Show the
refusal message `LEGAL_HOLD`.

**Narration:**
> Try to destroy it anyway and the app refuses — the comment is not written and no
> audit entry claims a decision. That's deliberate: the dangerous action is the one
> that must fail.

**Screen:** **Release hold** (reason), then **Destroy** again; show
`SCHEDULE_CONFLICT`.

**Narration:**
> Hold released — but this series is scheduled for transfer, not destruction. Also
> refused. An override exists, but only with an authorised rationale, and it is
> recorded as an override for ever.

**Screen:** **Transfer** + rationale → **Record transfer**. The Jira comment appears
in the issue's activity. Scroll the panel's audit block, showing *verified* and the
head hash.

**Narration:**
> Transfer recorded: a comment on the issue quoting the series, the rule, the due
> date, who decided and why, and the head of the audit chain. Every entry is hashed
> with the one before it, so editing history breaks the chain — and the app reports
> exactly where.

## 3:05–3:40 — The register

**Screen:** **Apps → Records register**. Classify two more issues on camera first if
time allows (`GOV-301` permanent, another due).

**Narration:**
> The register is the operational view: how much of the tracked work is classified
> at all, what falls due this quarter, what's frozen by a hold, and where the
> volume sits by function. Every number traces back to an audit chain in the app's
> own record store.

## 3:40–4:30 — Ask Rovo (the MCP bonus)

**Screen:** Rovo side panel with the **Records Steward** agent. Prompt:
*"Which records are due for disposition this quarter, and why? Can we destroy
GOV-318?"* Show the agent calling `records-compliance-register` and
`disposition-review`, then answering with series codes and dates.

**Narration:**
> The same nine operations are MCP tools exposed through Forge's `rovo:mcp` module —
> so an agent, or any MCP client, can run this review conversationally. The tools
> carry the guardrails with them: the agent can't destroy a held record either.
> The app also ships a skill and agent prompt that tell it to quote the rule and to
> stop when the answer is unclassified.

## 4:30–4:55 — Why it's built this way

**Screen:** simple diagram (issue → engine → cited disposition → guarded decision →
hash-chained audit; one engine feeding panel, register, agent, MCP client).

**Narration:**
> Deterministic engine, Forge storage only, no external services, no model in the
> decision path. Nine MCP tools, a reusable skill and an agent, all from the same
> code. Record a decision in the panel or ask an agent — identical guardrails,
> identical trail.

## 4:55–5:00 — End card

**Screen:** "Provenance for Jira — install link on the submission page. MIT licensed."

---

## Production notes

* Trim to **4:45** in the edit; keep a hard stop before 5:00.
* Add burned-in captions for the two refusal messages (`LEGAL_HOLD`,
  `SCHEDULE_CONFLICT`) — they are the money shots.
* If the voice track is Korean, add English subtitles; the rules allow a translation
  of the video, but English captions are simpler and safer.
* Blur the site URL if it contains a personal name.

### 대체 촬영안 (창기님용, 한국어 메모)

* 위 대본은 그대로 읽지 않으셔도 됩니다. 핵심 장면은 ①분류+근거, ②보류 상태에서
  폐기 거부, ③이관 기록 후 이슈 코멘트·감사체인, ④대장, ⑤Rovo 에이전트 — 이 다섯
  개만 순서대로 보여주시면 됩니다.
* 화면 녹화는 Windows면 `Win+G`, macOS면 `Shift+Cmd+5`로 충분합니다. 마이크는
  이어폰 마이크라도 괜찮고, 목소리 없이 자막만 넣어도 규칙상 문제 없습니다(영어 자막).
* 앱 배포·설치가 먼저 되어야 촬영이 가능하므로, `docs/DEPLOY.md` 4~6단계를 먼저
  마쳐 주세요.
