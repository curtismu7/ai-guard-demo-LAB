# No-AI-attribution CI gate

The owner rule remains unchanged: do not add an AI credit or any co-authorship trailer to a new commit message, pull-request body, issue, comment or tracked file. `scripts/check-no-ai-attribution.sh` still matches both forbidden forms case-insensitively; it does not allow a particular author, date or commit hash.

## Why the range changed

At `22a06db`, the tracked tree had **0** matches but CI reported five inherited commit messages. They are preserved unchanged:

- `8adc2f7` — PR #1, video tooling on the shared Story code;
- `2f328bf` — PR #2, call-result layout;
- `48d9210` — PR #3, optional real Protect signal;
- `ac41aa9` — PR #4, Protect response mapping;
- `938c9e5` — PR #5, optional Protect environment pass-through.

Each message contains a case-insensitive match for the prohibited co-authorship trailer, naming the human repository owner. These are genuine matches for the blanket trailer matcher, not matches for an AI-tool credit and not accidental keyword matches. They were introduced by the repository's first five squash merges on 2026-11-27/28, after the 2026-11-07 rule. GitHub run `46452593652` on current `main` reproduced the resulting gate failure. History is not rewritten, and these hashes are not allowlisted.

## Enforcement

- The complete checked-out tracked tree is always scanned. Any match fails, except the checker's own escaped pattern definition. Each new commit's file snapshot is also scanned, so a later clean commit cannot hide a credit introduced earlier in the event.
- The commit-message scan covers exactly the commits introduced by the current event, not every fetched ref or everything since a calendar date.
- Manual dispatch uses `github.sha...github.sha`, deliberately creating an empty event-new commit range. It still scans the current tracked tree, fails any credit there and validates both full SHAs. There is no loose fallback for PRs or pushes.
- Pull requests use `github.event.pull_request.base.sha...github.sha`: the base is the PR branch's recorded base commit and the tip is the merge commit checked out by GitHub Actions.
- Pushes to `main` use `github.event.before...github.sha`, covering all new main commits from the previous head to the new head.
- The checker requires two full SHAs, existing commits and an ancestral base. Missing, shallow, malformed or reset ranges fail closed. A new repository's first push requires an explicit range design before the gate can pass.
- Commits excluded from the current event, including the five above, are counted below the base as **inherited, non-fatal** disclosure. Unrelated branches never affect the result. They remain historical evidence; no blanket skip is installed.

This corrects the event range; it does not bless the five old trailers as permissible new work. A new subject, body or file credit fails regardless of author, matching case, branch or the state of old history. `scripts/check-no-ai-attribution.test.mjs` constructs isolated repositories to verify inherited/clean history passes, new subject/body/file credits fail, a later clean commit cannot hide a bad new commit, unrelated refs do not fail, valid push/PR ranges pass, and invalid ranges fail closed. These tests run in CI immediately before the real event gate.