# Agent run tab for ai-guard-demo-LAB

**Date:** 2026-11-29 · **Branch:** `feat/agent-run-tab` · **Guide:** `AI-DEMO-Standalone/docs/AGENT-RUN-ADOPTION-GUIDE.md`
**Cohort:** C (diagram-only lab) promoted to B — the engine names its stages, so the tab is honest.

## What the lab has today

- Tabs: Sidecar demo · Agentic Apps · Agent Registry · Data kinds · Custom rules · Sealed logging.
- The run engine is `POST /api/run` → `{ runs: [run] }`; a run is stages (`request`, `upstream`, `response`)
  each with `decision`, `reason`, `sidecar.ok/latencyMs/error`, `exchange.request/response`, `evaluations`.
- The UI derives diagram steps client-side (`web/src/lib/model.js` `buildSteps`), which is exactly a hop stream
  before it had a name.
- Mock/Real via TopMenu (`ModeToggle`); Real = ProtectAI sidecar on 8086.

## What moves where (inventory)

| Today | Agent run tab | Old place |
|---|---|---|
| Scenario picker + Simulate | use-case chips (runner pattern, one Run button) | unchanged on Sidecar demo |
| `buildSteps` text steps | `demo-hop/1` hops from a server-side `hopsOf` mapper | Sidecar demo keeps the diagram |
| verdict text | `replyOf(run)` derived from the hops; decision banner ALLOWED/REFUSED | Result card unchanged |
| run/decisions JSON | Evidence column Sequence/Movie reel/Topology/Tokens views | Log pane unchanged |

Nothing is removed; every existing tab, route, test id and panel stays.

## Tab order after

**Agent run** (first, default) · Sidecar demo · Agentic Apps · Agent Registry · Data kinds · Custom rules · Sealed logging.

## Server: `demo-hop/1` mapper

`server/src/hopsOf.js` maps each run to hops, keeping the old API response byte-identical (mapper output is a NEW
field `hops`, computed server-side; the mapper lives beside `h2Overview` and is called from `run`/`runAll`).

Hop kinds (all in the shared catalog):

| Stage | kind | from → to | verdict |
|---|---|---|---|
| request | `gateway-check` | client → gateway | ok / deny (block) / error (sidecar down, fail closed) |
| upstream | `agent-reply` | gateway → mcp (upstream lane) | ok / skip |
| response | `gateway-check` | mcp → gateway | ok / deny / skip |
| decision | `verdict` | gateway → hitl (decision lane) | ok / deny |

`enrichHop` extras: `kv` carries `{ latency, findings, reason }`; `stages` carries the sidecar exchange
status; Mock tokens raw, Real redacted (`tokens` opt). Every hop must pass `validateHop` in tests for
every scenario in both modes; the old `runs` array is untouched.

## Unhappy paths

- Sidecar outage (502/timeout): request hop verdict `error`, hop narrative names fail closed/open; reply says
  what the gateway did and nothing is invented.
- Fail-open allow with a refused check: verdict `error` on the check hop, run outcome allow — the reply claims
  only what happened.
- No run yet: evidence column shows its starter card; Run button disabled with reason.
- A run made before the tab existed (decisions list): hops are computed on read, no migration.
- Reset (TopMenu) clears turns, run and selection; a run finishing after Reset is dropped by generation counter.

## Definition of done

- [ ] `agent-run/` vendored byte-for-byte + pin test; prerequisites vendored (evidence, hop-detail, top-menu, diagram-kit present).
- [ ] Server hops valid `demo-hop/1` in both modes for every scenario; old fields untouched (golden test).
- [ ] Agent run first and default; all old tabs and the empty-hash default change only.
- [ ] Prompt history, dancing Ping mark, Now line, Try-next chips, Save run/Replay, copy button verified in browser (1600 + 375, light + dark).
- [ ] Lab suite green; browser screenshots in the PR; no secrets; GitHub `curtismu7`; no AI attribution.
