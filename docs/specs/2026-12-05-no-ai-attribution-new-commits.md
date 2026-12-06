# No-AI-attribution gate for new commits spec

**Status:** verified locally; awaiting independent review   **Owner:** main session, then repository owner

## Goal
CI must reject attribution added by a pull request or push without making the five inherited trailers on `main` permanently red. The rule itself does not change: new AI-attribution credits and authorship trailers are forbidden in commit messages and files; the final tree must stay clean.

## Diagnosis and protected behavior
`origin/main` at `22a06db` fails `scripts/check-no-ai-attribution.sh`: the tracked tree has zero matches, but five commits (`8adc2f7`, `2f328bf`, `48d9210`, `ac41aa9`, `938c9e5`) each have a case-insensitive co-authorship trailer for the human repository owner. All are squash-merged ancestors of `main` after the 2026-11-07 rule date. They are not named AI tools or false string matches, but are prohibited attribution under the current blanket matcher. The existing `--all --since=2026-11-07` scan examines every fetched ref by author/commit date, rather than changes introduced by the event.

Do not rewrite or remove those commits, add commit-specific exclusions, weaken the credit patterns, skip the job, or touch the conversion branch. Always scan the checked-out tracked tree and each new commit's own file snapshots. Only pull-request/push event-local commits are fatal.

## Acceptance criteria (each one a runnable check)
1. An isolated repository with an inherited credited ancestor and a clean new commit exits 0 for a pull-request range, prints the disclosed inherited count as non-fatal, and reports zero current-tree matches.
2. A clean ancestor plus a new commit whose subject or body contains either banned credit pattern exits 1 and names only the offending commit.
3. Either banned credit pattern introduced in a file by any new commit exits 1, including when the final checkout also contains it; the current-tree check independently exits 1.
4. A push from `before` to `after` evaluates `before..after`; a pull request evaluates the fetched base/tip through `base...head`. Unrelated refs and pre-base commits cannot make the event fail.
5. CI supplies validated full-SHA range endpoints and full history for both events; the check refuses an absent/invalid range rather than skipping. Positive and negative tests run inside CI before its real gate.
6. The broad existing credit match remains case-insensitive for all new commits; no baseline hash or blanket skip is accepted. Documentation identifies the five inherited trailers accurately and states that old history remains intact.

## Unhappy paths (each needs a check too)
- The five inherited commit messages remain readable and unchanged; only the current base comparison makes them non-fatal.
- A brand-new repository/root commit has no before SHA: fail closed with an actionable range error rather than silently pass.
- Missing, malformed, non-commit, reversed, or shallow range endpoints must fail closed and explain how to fetch the base.
- Matching text is never echoed by the gate or its fixtures' test output; test fixtures construct the patterns dynamically.
- Multiple new commits are examined, so attribution in an earlier new commit cannot be hidden by a later clean commit. File introductions cause failure even when a later commit removes the credit from the final tree.

## Out of scope
No application, conversion, UI, historical, meta-repository, submodule, or other-lab edits. No push, PR, merge, deploy, tenant or credential operation. No blanket retention of all old `main` commits as an allowlist: inherited inspection is for disclosure; the event range determines fatal failures.

## Protected / must not break
Current-tree scanning; broad case-insensitive matching; human attribution prohibition; existing forbidden-strings and gitleaks jobs; Node 26 CI; the other CI checks are not made optional. Historical evidence and PRs #23/#24 remain untouched.

## Verification plan
Write the isolated fixture tests first and capture failures against the original script. Implement the smallest shell/workflow/docs change, then run the new test file alone and through the repository suite on Node 26. Run the real gate at the committed head with `origin/main` as base and with an explicit inherited/clean fixture. Run `actionlint .github/workflows/ci.yml`, `bash -n scripts/check-no-ai-attribution.sh`, the full local repository gate, and inspect the final diff. Save logs and the patch only in the assigned scratch directory. Independent main-session review and all real GitHub checks precede any owner-authorized merge.

## Local verification summary (2026-12-05)
1. At `22a06db`, before the fix, the gate reports tree `0`, five matching commits and exit 1. The inherited/clean and invalid-range tests reproduced failure: 3 passes, 2 failures under the original script.
2. With the new script, six Node 26 gate tests pass: inherited/clean pass; baseline disclosed; subject/body failed; unrelated history excluded from fatal checks; file failed; intermediate file credit still reported after removal; malformed/missing/reversed ranges failed; valid two-/three-dot ranges passed. Current `origin/main` range has `0` tree, `0` message, `0` new file matches and inherited `5`.
3. CI identifies the current PR base or push `before`, and full checkout history is retained. `actionlint`, `shellcheck`, `bash -n` and `git diff --check` are clean. The real event cannot be run without a push (not performed).
4. Unrelated accessible history itself has a case-different body credit and demonstrated failure, not just an ignored clean result. The new-file negative covers an ordinary explanatory-credit example; no syntax-anchored waiver was added.
5. Fixture cases exercise only current-base inherited counts and each introduced file snapshot, plus the final tree at `0`/`1`.
6. The matched shell pattern bytes are unchanged. `docs/no-ai-attribution-ci.md` preserves the five exact hashes and reasons and explicitly retains the broad rule; the current-tree count 0 confirms no accidental credit literal in the docs or dynamic test fixtures.

### Independent-review P3 correction, same date
Manual dispatch had no base/tip fallback, so it failed before scanning. Both bases now use only the event's current `github.sha` for dispatch (empty new-commit set), while PR/push have their existing explicit endpoints. The current tree remains fatal. Seven-test regression was failing first (6 pass/1 fail on old workflow), then 7/7 after the dispatch-only fix. Work required precise current-tree fixtures: base vs current HEAD with a planted credit cannot pass merely because the empty range has zero new snapshots.

Browser: not applicable; no UI change. Heavy work was local because `air-test` exited 3 (Air unreachable). Node v26.8.2, sequential commands.

### Full suite evidence, including pre-existing base failures
Full `npm test`: server **188/188** passes, web **374/374**, legacy scripts **52/56**. Four unrelated content/talk-track failures remain: two stale UI/content checks, stale talk-track output and its missing old H2 component. GitHub's latest `main` also fails these existing build checks; no application/content fix is in scope. The responsible main session must account for these before expecting an unambiguously green CI PR. `npm run build` exited 0 in this branch. Local evidence paths are supplied to the main session; no real GitHub check is green because no push is authorized here.