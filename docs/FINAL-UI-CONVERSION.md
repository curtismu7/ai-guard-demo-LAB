# Final UI conversion

Updated 2026-12-05. This is a Tier 2 conversion; the exact committed diff is independently reviewed before an unmerged draft PR is published.

## Presenter-visible result

The shell uses the final shared TopMenu, theme/text-size View, Present, Story, neutral Mock/Real and `/api/shelf` integration, and the canonical responsive styles. The Agent run starts with the Guard agent chat, starter chips and an All-prompts picker—not a scenario list and Run button. All three inputs use the same `ask(text)` handler.

The original Sidecar demo, Agentic Apps, Agent Registry, Data kinds, Custom rules and Sealed logging tabs remain. Their scenario outcomes, personas, exact request/response evidence, PII masking, diagrams, Story, videos and release notes are retained. The evidence column defaults to Sequence and keeps Movie reel, Topology and Tokens. There is no Flow view in this lab; guardrail runs issue no tokens, and Tokens says so rather than inventing evidence.

## Chat safety and one run engine

- Mock chat deterministically interprets presenter language, then calls the same scenario service used by `POST /api/run`. It quotes the returned outcome and points to the run's revealed hops/raw evidence. No model is invoked. Help, unknown, blank/oversized and hostile text produce safe responses without a fallback scenario or rendered markup.
- Real chat uses the shared key-optional tool loop and the same scenario service. Missing `AI_GUARD_ANTHROPIC_API_KEY` returns `503 agent_not_configured`; no secret appears in metadata/replies. A scoped runtime guard permits only `api.anthropic.com` during a Real turn and releases it in `finally`. Hosted se-mock cannot reach the Real agent loop.
- Limits are 2,000 characters per message, 40 messages/12 kB of history, six tool calls and eight model calls per turn. Client/API failures and unavailable-agent responses never synthesize ALLOW, a successful verdict or evidence. Reset invalidates late results; late mode-switch replies cannot populate the new mode.

No live Real/model validation, credentials, tenant access, deployment or Docker operation was performed.

## Immutable provenance and accepted deviations

Pinned sources are recorded in [the conversion spec](specs/2026-12-05-final-ui-conversion.md) and enforced by `scripts/final-ui-provenance.test.mjs`:

- Shared packages: `da1b968c1eb3b4824cc2a685fb261a6a5669a052`, with only PR #913's TopMenu labels from `73f992b7d971e52b5e147508ea59f8b65bcfceec`. Both stylesheets and TopMenu match their pinned hashes; later Shelf changes are excluded. The existing `da1b968c` Shelf implementation is retained.
- Chat package: `fe4b2756a74386d3e316bf89d4aa7b30dc217b96`; lockfile dependency data only: `1b5dd6697570d921ff0c8a323f9c365c9e30326b`. Workflow changes are excluded.
- Only lab-owned `ReleaseNotes.jsx` remains a non-chat package exception, unchanged. The earlier local stylesheet deltas were fully reconciled, not preserved as a hybrid.
- The transposed `JsonPane.sha256` digest was corrected without modifying the component. An intentionally absent shared avatar PNG is documented in `agent-run.sha256`; initials already provide the fallback.
- `@anthropic-ai/sdk` 1.17.0 is server-only, Apache-2.0, and outside the web bundle. `@xyflow/react@^12.12.0` stays; Motion was not added. Lockfile auditing reports the same five findings as baseline (no new vulnerability or category). No new credentials were created, so no Bitwarden entry is needed.

## Verification evidence

Local Node **26.8.2** fallback was used because `air-test` failed with exit 3 and its retry timed out. Logs and screenshots remain outside the repository.

| Check | Result |
| --- | --- |
| Failing-first regressions | Present store test failed before the fix; meaningful permit and other chat/recovery tests also failed before their implementations. The complete final run passes 207/207 server tests, 387/387 web tests (including 24 App shell and 12 Agent-run tests) and 53/53 script tests (including 3 provenance tests). An initially misplaced agent-test import and two legacy single-Shelf-link assumptions were found by that complete run and corrected, not excluded. |
| Production build/doctor | Passed on Node 26.8.2. Existing Vite >500 kB chunk warning only. Doctor passes with `STANDALONE_ENV=/nonexistent/none`. |
| Production Chromium | Final isolated run on 7905/7906 passed all checks: all legacy scenarios/raw exchanges/PII/thresholds/outages/diagram/sealed logging plus chat input parity, help/unknown/hostile and exact long transcript, evidence, Story, Present, View, Shelf, Reset and zero external requests/page errors/dialogs. |
| Responsive/accessibility | 1600/900/375 screenshots inspected in light/dark; no horizontal page overflow. Keyboard tab order, text-size and Escape focus restoration passed. Optional axe-core 4.14.1 WCAG A/AA scans at 1600 light, 1600 dark, 900 light and 375 dark returned zero violations. |
| Generated/static/security | `npm run content-pack`, `npm run talk-track` and their stale-output tests pass. Four inherited generated/doc test failures are repaired at source: absent H2 banner, obsolete component/tab references, stale Learning-Hub story-card wording and an H2 term whose “Ping release claim” tag was accidentally inconsistent. `actionlint`, `gitleaks`, host/UUID checks and `git diff --check` pass. The forbidden-list secret is unavailable locally, so that portion is left to CI rather than claimed locally. |
| Pins and conformance | `check-ui-standard.sh` with `STANDALONE_UI_CANONICAL` set to actual `da1b968c` bytes passes; its ordinary run against current shared main says DRIFT, which is expected because later main bytes are deliberately excluded. CI's comparison commit is pinned to `da1b968c` for the same reason. `check-drift.sh` therefore has that expected stylesheet failure. `check-css.sh` also reports colour literals and one reduced-motion `!important` in the unchanged pre-existing pinned `story/story.css` package. Conformance `--new` has one failure, rule 25: the lab has never carried the unrelated `GatewayTrace` package. Neither gap is hidden by editing shared bytes or adding an unrelated GatewayTrace implementation. |

The browser uses isolated `HOME`, `STANDALONE_ENV=/nonexistent/none`, a free port and initial `/api/info` confirmation of local Mock. `E2E_AXE_PATH` optionally points to the vetted scratch axe script; the app does not depend on or ship axe, change CSP, or expose the scanner through a route.

## Parked items

Real behavior is unvalidated by design. The five dependency findings predate this conversion. The four baseline generated-content/documentation inconsistencies are repaired narrowly at their existing sources and now pass. The remaining pinned-story CSS, current-main drift and unrelated GatewayTrace rule gaps are disclosed above. PR #23 is unrelated and untouched; its temporary CI allowance is superseded by this conversion's provenance/gate coverage and does not authorize any new exception.
