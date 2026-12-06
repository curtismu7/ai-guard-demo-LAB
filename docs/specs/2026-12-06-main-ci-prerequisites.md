# Integrated current-main CI prerequisites

**Date:** 2026-12-06

**Tier:** 2 — shared CI prerequisite; draft publication requires exact-head independent review.

## Purpose and composition

Provide one testable ancestor for conversion #24 instead of claiming three independent red branches are green. Starting at `main` `22a06db15fc0f06505ec7081e18acdbb186bbbe2`, this branch applies the already independently reviewed changes from attribution #25 (`cbc6319`, `610f019`), content #26 (`f34b293`, `ff7087a`), and the local E2E selector repair (`609d782`). Their content is preserved, but cherry-picking gives them new commit identities; the exact integrated tree must be reviewed and verified again.

The final delta also replaces the old vendored `web/src/standalone-ui.css` with the approved immutable snapshot from `AI-DEMO-Standalone` `da1b968c1eb3b4824cc2a685fb261a6a5669a052`, regenerates only its checksum through `scripts/check-ui-standard.sh --pin`, and points CI's canonical URL at that same immutable commit. The accepted hand-vendored TopMenu and ReleaseNotes deviations are untouched. No later shared-main change is admitted.

The shared `.card` display grid creates min-content auto tracks, so this app's findings table caused horizontal page overflow at 390px in both themes. Add the app-owned `grid-template-columns: minmax(0, 1fr)` track to `.card`, leaving the table's local scroll wrapper and canonical shared bytes intact. The original failing-first E2E assertions prove both previous failures become passes.

## Acceptance criteria

1. The old mutable-main stylesheet comparison fails; the new comparison passes against both the approved downloaded snapshot and the checked-in checksum. Current bytes equal the reviewed conversion #24 stylesheet exactly (`726e22dd…8797`).
2. The attribution checker rejects new commit-message and new-file credits, including an intermediate file later removed, while inherited `main` history is disclosed rather than fatal. Manual-dispatch same-SHA ranges still scan the current tree; malformed/reversed/shallow ranges fail closed.
3. All existing unit/content/script tests pass and generated content remains deterministic. Production Chromium passes the original Sidecar, Data kinds, Custom rules and Sealed logging checks, with region-owned selectors and no weakened assertions.
4. Production build, doctor, configured forbidden-string scan, gitleaks, workflow syntax and immutable shared comparisons pass. Any generic inherited advisory stays disclosed, not removed.
5. Commit the exact integrated tree, export and authenticate its patch, obtain independent P0–P3/CLEAN review, and only then publish a draft with fresh GitHub CI. No merge occurs without owner authorization; #24 is not rebased until its prerequisite main base is merged.

## Unhappy paths and out of scope

- Do not weaken attribution patterns, skip checks, rewrite inherited history, point to mutable shared `main`, or treat a passing unit suite as a substitute for E2E.
- Do not modify #25, #26, #24 or #23; this is an additional draft, not an implicit change to another agent's PR.
- No product behavior changes in this integration beyond bringing its current-main content into agreement with the actual Sanitize behavior. No Real/model/tenant, deployment, Docker rebuild, shared/meta/submodule or credential action.
- The Air is unreachable by SSH; local Node 26.8.2 is the permitted heavy-work fallback and is not labelled an Air run.
