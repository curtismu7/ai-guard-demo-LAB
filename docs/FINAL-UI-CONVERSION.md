# Final UI conversion

Updated 2026-12-05. This is a Tier 2 conversion; the exact committed diff is independently reviewed before an unmerged draft PR is published.

## Presenter-visible result

The shell uses the final shared TopMenu, theme/text-size View, Present, Story, neutral Mock/Real and `/api/shelf` integration, and the canonical responsive styles. The Agent run starts with the Guard agent chat, starter chips and an All-prompts picker—not a scenario list and Run button. All three inputs use the same `ask(text)` handler.

The original Sidecar demo, Agentic Apps, Agent Registry, Data kinds, Custom rules and Sealed logging tabs remain. Their scenario outcomes, personas, exact request/response evidence, PII masking, diagrams, Story, videos and release notes are retained. The evidence column defaults to Sequence and keeps Movie reel, Topology and Tokens. There is no Flow view in this lab; guardrail runs issue no tokens, and Tokens says so rather than inventing evidence.

## Chat safety and one run engine

- Mock chat deterministically interprets presenter language, then calls the same scenario service used by `POST /api/run`. It quotes the returned outcome and points to the run's revealed hops/raw evidence. No model is invoked. Help, unknown, blank/oversized and hostile text produce safe responses without a fallback scenario or rendered markup.
- Real chat uses the shared key-optional tool loop and the same scenario service. Its `steps[].run` outcome is normalized into the shared `result` evidence path at `/api/chat`, with a lab-adapter fallback for the shared response shape. Missing `AI_GUARD_ANTHROPIC_API_KEY` returns `503 agent_not_configured`; no secret appears in metadata/replies. Scoped runtime permits cover only `api.anthropic.com` during a Real turn, the configured PingOne Protect token/risk hosts during evaluation, and an explicitly opted-in `host.docker.internal` sidecar during its HTTP call. Every permit is released in `finally`. Hosted se-mock cannot reach the Real agent loop. Compose forwards the optional model/key variables from the gitignored local `.env` with empty/example values only; no key is baked into the image.
- Limits are 2,000 characters per message, 40 messages/12 kB of history, six tool calls and eight model calls per turn. Client/API failures and unavailable-agent responses never synthesize ALLOW, a successful verdict or evidence. Reset invalidates late results; late mode-switch replies cannot populate the new mode.

No live Real/model validation, credentials, tenant access, deployment or Docker operation was performed.

## Immutable provenance and accepted deviations

Pinned sources are recorded in [the conversion spec](specs/2026-12-05-final-ui-conversion.md) and enforced by `scripts/final-ui-provenance.test.mjs`:

- Shared packages: `da1b968c1eb3b4824cc2a685fb261a6a5669a052`, with only PR #913's TopMenu labels from `73f992b7d971e52b5e147508ea59f8b65bcfceec`. Both stylesheets and TopMenu match their pinned hashes; later Shelf changes are excluded. The existing `da1b968c` Shelf implementation is retained.
- Chat package: `fe4b2756a74386d3e316bf89d4aa7b30dc217b96`; lockfile dependency data only: `1b5dd6697570d921ff0c8a323f9c365c9e30326b`. Workflow changes are excluded.
- Only lab-owned `ReleaseNotes.jsx` remains a non-chat package exception, unchanged. The earlier local stylesheet deltas were fully reconciled, not preserved as a hybrid.
- The transposed `JsonPane.sha256` digest was corrected without modifying the component. An intentionally absent shared avatar PNG is documented in `agent-run.sha256`; initials already provide the fallback.
- `@anthropic-ai/sdk` 1.17.0 is server-only, Apache-2.0, and outside the web bundle. `@xyflow/react@^12.12.0` stays; Motion was not added. Lockfile auditing reports the same five findings as baseline (no new vulnerability or category). No new credentials were created, so no Bitwarden entry is needed.

## Independent review remediation

The independent exact-head review of `46940ee95e3482245709a33474e4cb814a02d3e0` returned NO-GO with four P1 and three P2 findings. Each received a failing-first regression before its fix:

1. Normalize Real `steps[].run` into the existing `result`/evidence/decision refresh path; use `hopsOf()` in the Real-shaped UI fixture just as the run service does.
2. Permit PingOne Protect's configured token/risk hosts only for the evaluation and relinquish both afterward.
3. Permit the already-opted-in Docker `host.docker.internal` sidecar only around its own calls, including admin operations.
4. Forward the optional Real model/key through Compose and document only empty/example values.
5. Announce actual scenario-run start/end events, target the verdict banner in Story, and give its Agent step the Direct prompt injection starter. A regression specifically prevents the generic press from selecting the first benign chip. Story state is exposed through lab-owned DOM attributes rather than a test-only global or changes to the pinned Story engine.
6. Rely on the unchanged pinned `ChatPanel.jsx` guard, which returns before clearing the draft on a busy submit; the adapter no longer duplicates it with state/effects. The actual panel path runs one request and retains a distinct visitor draft through completion.
7. Render the initial Guard-agent greeting outside transcript history, again without changing pinned chat bytes.

The main-session exact-head review of `80797c3055fcc596963efd751ec40520cd7f13c5` returned NO-GO on two findings and a docs-count correction. Their regressions failed first: the redundant adapter recovery is removed in favor of the pinned panel's busy guard, and its `{who,text}` transcript is mapped at the adapter with the panel's exact `filter(!error).slice(-40).map` into ordered `{role,text}` history for both Mock and Real calls. A Real-shaped multi-turn test also runs the received history through the unchanged shared `clipHistory`, proving its ordered `content` shape. No model is invoked by these tests.

An independent main-session exact-head review of the new committed remediation is pending; publication remains gated on CLEAN. No NO-GO head was published, and PR #23 is untouched.

## Verification evidence

Local Node **26.8.2** fallback was used because `air-test` failed, the retry timed out, and direct SSH to the Air timed out. Logs and screenshots remain outside the repository.

| Check | Result |
| --- | --- |
| Failing-first regressions | All seven original review findings failed before remediation, as did the Agent Story's initial benign-chip branch selection. The re-review regressions failed against `80797c3`: three focused checks caught raw `{who,text}` history, inclusion of error turns and the redundant recovery; production Chromium caught the same raw history and dueling-draft behavior. The focused fixed run passes 19/19 Agent-run checks, including Real-shaped multi-turn history. The complete fixed run passes 210/210 server tests, 395/395 web tests and 54/54 script tests (including 3 provenance tests). No assertion was weakened to accommodate the implementation. |
| Production build/doctor | Production build passes on Node 26.8.2, with only the existing Vite >500 kB chunk warning. Doctor passes on isolated free ports 7904–7906; the default sidecar port was already occupied by another local process. |
| Production Chromium | The final isolated Mock run on 7907/7908 records **145 PASS lines and zero failures**: **144 explicit `check()` assertions plus one aggregate axe assertion covering four WCAG states**. Two added scenario responses verify the exact first `history: []` and the second ordered `{role,text}` request; a delayed response through the actual pinned panel proves one execution and a retained distinct draft during and after the busy attempt. All legacy scenarios/raw exchanges/PII/thresholds/outages/diagram/sealed logging plus chat input parity, help/unknown/hostile and exact long transcript, evidence, Present, View, Shelf and Reset pass. Story demonstrably selects Direct prompt injection, shows REFUSED, completes reveal and exposes the actual Prompt-injection finding, threshold and raw `/inspect` JSON exchange. The run observes zero external requests/page errors/dialogs. |
| Responsive/accessibility | Desktop/tablet/375 px screenshots are captured and inspected in light/dark; no horizontal page overflow. Keyboard tab order, text-size and Escape focus restoration pass. The final axe-core 4.14.1 WCAG A/AA scan from the existing external scratch install reports zero violations at 1600 light, 1600 dark, 900 light and 375 dark. |
| Generated/static/security | `npm run content-pack`, `npm run talk-track` and their stale-output tests produce no diff. `actionlint`, `gitleaks`, configured forbidden-identifier scanning, host/UUID checks and `git diff --check` pass. The historical-attribution helper reports five inherited remote-history commits in this scratch clone; their text is not reproduced or rewritten, and the tracked tree has zero matches. The remote `main` history is independent of local refs and its latest remote snapshot must satisfy repo policy before publication. |
| Pins and conformance | `check-ui-standard.sh` with `STANDALONE_UI_CANONICAL` set to actual `da1b968c` bytes passes; its ordinary run against current shared main says DRIFT, which is expected because later main bytes are deliberately excluded. CI's comparison commit is pinned to `da1b968c` for the same reason. `check-drift.sh` therefore has that expected stylesheet failure. `check-css.sh` also reports colour literals and one reduced-motion `!important` in the unchanged pre-existing pinned `story/story.css` package. Conformance `--new` has one failure, rule 25: the lab has never carried the unrelated `GatewayTrace` package. Neither gap is hidden by editing shared bytes or adding an unrelated GatewayTrace implementation. |

The browser uses isolated `HOME`, `STANDALONE_ENV=/nonexistent/none`, a free port and initial `/api/info` confirmation of local Mock. `E2E_AXE_PATH` optionally points to the vetted scratch axe script; the app does not depend on or ship axe, change CSP, or expose the scanner through a route.

## Parked items

Real behavior is unvalidated by design. The five dependency findings predate this conversion. The four baseline generated-content/documentation inconsistencies are repaired narrowly at their existing sources and now pass. The remaining pinned-story CSS, current-main drift and unrelated GatewayTrace rule gaps are disclosed above. PR #23 is unrelated and untouched; its temporary CI allowance is superseded by this conversion's provenance/gate coverage and does not authorize any new exception.
