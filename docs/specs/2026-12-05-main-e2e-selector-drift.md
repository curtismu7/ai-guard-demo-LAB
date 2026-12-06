# Current-main full-E2E selector and tab-flow repair spec

**Status:** locally verified candidate; unpublished; independent review still required   **Owner:** main session after independent review

## Goal
Make the existing production-browser walk exercise the real Sidecar demo custom prompt and the intentionally separate Data kinds, Custom rules and Sealed logging flows. Correct the test's stale ownership and tab assumptions without changing the product UI or weakening its functional assertions.

## Failing-first evidence
At exact `origin/main` `22a06db15fc0f06505ec7081e18acdbb186bbbe2`, fresh `npm ci`, production `npm run build` and full `E2E_PORT=7908 npm run e2e` exit 1 at line 68. `getByLabel('Prompt sent by the client')` resolves multiple mounted textareas and waits on the hidden `#custom-text`; it cannot establish the intended visible control. This is not satisfied by the unit/content coverage.

## Ownership diagnosis
The default view is now Agent run. `#custom-text` belongs to Sidecar demo, `#h2-text` to Data kinds and `#seal-text` to Sealed logging. The prompt label is duplicated by intentionally mounted panels; the current Sidecar scenario control is a labelled Scenario `<select>` which replaces the prior radio labels. The duplication at document level is therefore locator drift, not a demonstrated product-accessibility defect. The old script also still addresses controls moved to Custom rules and Sealed logging as if they were on Data kinds. Each interactive region is selected explicitly; no control is hidden or removed to create a passing result.

## Acceptance criteria
1. Before driving the Sidecar demo, the browser selects its actual tab and resolves `Prompt sent by the client` through the accessible `Sidecar demo` region. Exactly one matching prompt belongs to that region; typed text is checked in that same control. No `.first()`, forced click, generic fallback or product-label change is used.
2. Every Sidecar custom-text action in the script uses that owned locator. Its run controls are addressed in the same region, preserving the existing keyboard, outage, hidden-character and hostile-text checks.
3. The existing separate Data kinds `#h2-text` input and off/on detection assertions remain. The example rule is added and rejected on Custom rules, then exercised through Data kinds as intended. Sealed logging uses its own `#seal-text`, run/record controls and existing decrypt/refusal assertions. No mounted-tab coverage or hidden semantics are removed.
4. Full production `npm run e2e` at the new committed head exits 0 with zero failed checks, no browser exceptions or external requests. It must include a successful return to the visible Sidecar prompt.
5. Production E2E, production build, doctor and security scans pass. The independent base's four known content failures must be measured against the already-reviewed PR #26, or an explicitly separate combined verification worktree, rather than falsely labelled failures of this selector-only change. Both exported patch forms reproduce the exact committed tree from `22a06db`; no PR is opened before independent CLEAN review.

## Unhappy paths
- A missing, hidden or duplicated prompt in the named demo region remains an E2E timeout/strictness error, not silently redirected to another form.
- A moved or missing Custom rules or Sealed logging control must still fail, with its separate gateway input preserved.
- Return to Sidecar demo must expose its own visible prompt, not the previously active data-protection control.
- Do not mistake an early exit or a partial browser probe for a full-flow green result.

## Out of scope
No product UI, styles or labels; no attribution/content/conversion branch changes; no application/server behavior, new dependencies, generated content, other PRs, shared/meta/submodule work, Real/tenant calls, deployment or publication. Existing unrelated Rollup/dependency warnings are not opportunistically changed.

## Protected / must not break
The mock server started by the real E2E command, all original scenario/gateway/redaction/keyboard/theme assertions, separate data-protection mounts and their existing visibility, all current tab components, and the first two review candidates.

## Verification plan
Change only `scripts/e2e.mjs` and this spec. Rerun full production Chromium to expose the next real failure if any, inspect its ownership before the next edit, then run the complete flow on the committed head. Run unit/script suites, build, doctor and security scans; inspect screenshots and exact diff. Export `format-patch` and binary diff with SHA-256, validate both from a clean detached `22a06db` checkout, and stop at a clean local commit for independent review.

### Observed follow-on failures and preserved coverage

- The first prompt-scoped run passed its owned prompt check, then failed on the removed `label.pick` scenario radios. The existing scenario list and exact IDs now select the labelled `<select>`; every scenario/run expectation, keyboard reach assertion and decision/redaction check remains. An added check verifies each requested selection rather than silently choosing another scenario.
- All five Sidecar custom-run clicks use the same region-owned button as its prompt; the keyboard assertion still proves the typed value landed only there.
- Custom-rule paste/refusal happens on Custom rules and detection runs return to Data kinds. Sealed-log key setup, `seal-text` run, ciphertext comparison and in-page decrypt stay together on Sealed logging. Existing `#panel-h2` ownership is corrected to the installed `#panel-kinds` panel.
- Return to Sidecar demo now fills and checks that exact visible prompt. No `.first()` fallback is used for the prompt selector or the return assertion.
- The next full run passed the owned prompt, its typed-value check and all control-reach checks except the initial focus assumption. Clicking the tab button establishes focus there, so a following Tab does not represent document-start navigation. The probe reloads the already-acknowledged demo route, checks that the modal remains closed, then measures its first actual Tab stop at the skip link.
- The same run successfully ran the first scenario, then found the request exchange collapsed behind its new expand control. The E2E expands the real request stage before using its existing JSON button and before the hidden-character checks. It likewise expands the response stage for the original PII mask assertion. The original text/redaction assertions are unchanged; the full walk reached and passed all three data-protection flows and the external-request/error/dialog guards.
- The MacBook Air SSH connection timed out at verification time, so production build and browser runs use local Node 26.8.2; this is the permitted fallback, not an Air-green claim. Existing Rollup `infoCache` and chunk-size warnings remain outside this test-only repair. The full main-base suite has the known 188 server / 374 web pass and 46-of-50 script result: its four failures are the independently reproduced content assertions repaired by PR #26, not covered or edited by this lane. A separate detached combined-verification worktree may supply exactly that already-reviewed content commit, but is not a publication or a change to either candidate.
