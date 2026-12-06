# Content review P2: Sanitize outcome claims

**Status:** built; full local gate passed, awaiting independent re-review   **Owner:** main session after independent re-review

## Goal
Correct current-generated and user-facing prose on the existing content branch so it matches the shipped Sanitize gateway behavior. This new commit fixes only the P2 review finding after the four earlier content repairs; it does not reopen the attribution or E2E lanes.

## Failing-first evidence
At `f34b293`, generated `docs/talk-track.md` says both that the app does not model Sanitize and that it only allows, alerts or blocks. The same unsupported claim is in the live `h2.js` field source and README. Actual `Outage.jsx` offers mask-and-forward Sanitize, `gateway.js` records `outcome: sanitize`, and existing server/UI tests prove it.

## Acceptance criteria
1. A focused source assertion fails at `f34b293` and uniquely identifies outcome prose rather than matching unrelated four-capability test wording.
2. `server/src/h2.js`, the live shared API/table/content source, says this app supports allow, alert, sanitize and block. The deck's outcome list remains distinctly labelled as the deck's claim.
3. The talk-track generator accurately limits Sanitize: on a request with findings that do not block, the app masks offending text, forwards it, and records SANITIZE; a blocking threshold takes precedence. It does not claim a real product behavior was checked or imply Sanitize is unqualified success.
4. README's current user-facing unsupported-Sanitize text is corrected. Repo content-pack/talk-track/docs sweeps find no live Sanitize-unsupported claim. Historical completed implementation specs are not rewritten.
5. Both generated artifacts are regenerated through repository commands. The original 13 focused tests plus the new assertions pass; full tests/build/doctor and security checks pass. No prose-driven UI or browser behavior changed.

## Unhappy paths
A new unsupported assertion elsewhere in current content must still fail. Do not make Sanitize a default, weaken block precedence, imply complete secret removal, or turn the app demonstration into a claim about unmeasured product behavior. Do not merely change the generated artifact by hand.

## Out of scope
No E2E selector work, UI/source behavior, shared/meta/submodule work, attribution/conversion changes, other PR, Real/tenant calls, deployment or publication.

## Protected / must not break
Original eight-file content diff's intended repairs and assertions, deterministic source-to-artifact generation, all successful gateway/UI Sanitize behavior, honest deck/app distinction, and both previous review worktrees.

## Verification plan
Add and run a failing source assertion before changes. Correct `h2.js`, generator and README, regenerate, run focused and full suites/build/doctor/gitleaks. Commit on `fix/main-content-talk-track`, verify exact binary base diff and its SHA-256, then stop for main-session independent re-review.
