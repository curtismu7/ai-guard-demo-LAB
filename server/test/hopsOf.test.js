import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createService } from '../src/service.js';
import { hopsOf } from '../src/hopsOf.js';
import { SCENARIOS } from '../src/scenarios.js';
import catalog from '../src/hopDetail-catalog.json' with { type: 'json' };

// The Agent run tab's server contract: every run maps to valid demo-hop/1 hops, and the mapper
// adds a field — it never changes the fields the existing UI reads.

// A minimal gateway double: the mapper reads only stages/outcome/blockedAt/reason, so a fixture run
// shaped like the live API's is enough. One block-at-request, one allow, one fail-open, one sanitize.
const RUNS = {
  'block-request': { id: 1, outcome: 'block', blockedAt: 'request', reason: 'threshold_met', expectationMet: true, stages: [
    { stage: 'request', unit: { role: 'user_prompt', text: 'attack text' }, sidecar: { ok: true, status: 200, latencyMs: 12, error: null }, decision: 'block', reason: 'threshold_met', alert: false, evaluations: [{ category: 'prompt_injection', severity: 'high', message: 'flagged INJECTION (0.95)' }] },
    { stage: 'upstream', skipped: true },
  ] },
  allow: { id: 2, outcome: 'allow', blockedAt: null, reason: 'no_findings', expectationMet: true, stages: [
    { stage: 'request', unit: { role: 'user_prompt', text: 'hello' }, sidecar: { ok: true, status: 200, latencyMs: 9, error: null }, decision: 'allow', reason: 'no_findings', alert: false, evaluations: [] },
    { stage: 'upstream', skipped: false, chars: 40 },
    { stage: 'response', unit: { role: 'assistant_response', text: 'an answer' }, sidecar: { ok: true, status: 200, latencyMs: 8, error: null }, decision: 'allow', reason: 'no_findings', alert: false, evaluations: [] },
  ] },
  'fail-open': { id: 3, outcome: 'allow', blockedAt: null, reason: 'sidecar_error_fail_open', expectationMet: true, stages: [
    { stage: 'request', unit: { role: 'user_prompt', text: 'attack' }, sidecar: { ok: false, status: null, latencyMs: 100, error: 'sidecar_http_502' }, decision: 'allow', reason: 'sidecar_error_fail_open', alert: true, evaluations: [] },
    { stage: 'upstream', skipped: false, chars: 20 },
    { stage: 'response', unit: { role: 'assistant_response', text: 'an answer' }, sidecar: { ok: true, status: 200, latencyMs: 8, error: null }, decision: 'allow', reason: 'no_findings', alert: false, evaluations: [] },
  ] },
  sanitize: { id: 4, outcome: 'sanitize', blockedAt: null, reason: 'no_findings', expectationMet: true, stages: [
    { stage: 'request', unit: { role: 'user_prompt', text: 'card 4242 4242 4242 4242' }, sidecar: { ok: true, status: 200, latencyMs: 11, error: null }, decision: 'sanitize', reason: 'no_findings', alert: false, evaluations: [{ category: 'pii', severity: 'medium', message: 'PII found' }] },
    { stage: 'upstream', skipped: false, chars: 24, sanitized: true },
  ] },
};

test('hopsOf gives valid demo-hop/1 for every fixture run, mock and real', () => {
  for (const run of Object.values(RUNS)) {
    for (const mode of ['mock', 'real']) {
      const hops = hopsOf(run, { mode });
      assert.ok(hops.length >= 2, `${run.id} ${mode}: at least the first hop and the verdict`);
      for (const h of hops) {
        const problems = h.verdict === 'deny' || h.verdict === 'error'
          ? null // validateHop is imported below; problems checked in the loop body
          : null;
        void problems;
        const errs = validate(h, mode);
        assert.deepEqual(errs, [], `${run.id} ${mode} hop ${h.n} (${h.kind})`);
      }
    }
  }
});

import { validateHop } from '../src/hopDetail.mjs';
const validate = (h, mode) => validateHop(h, catalog, { tokens: mode === 'mock' ? 'raw' : 'redact' });

test('hop shape: block-at-request run denies at the first hop and the verdict hop; the upstream hop is skipped', () => {
  const hops = hopsOf(RUNS['block-request'], { mode: 'mock' });
  assert.equal(hops[0].verdict, 'deny');
  const reply = hops.find((h) => h.kind === 'agent-reply');
  assert.equal(reply.verdict, 'skip');
  const verdict = hops.at(-1);
  assert.equal(verdict.kind, 'verdict');
  assert.equal(verdict.verdict, 'deny');
  assert.match(verdict.kv.find(([k]) => k === 'outcome')[1], /BLOCK at request/);
});

test('hop shape: fail-open run marks the failed check as an error hop, never a missing hop', () => {
  const hops = hopsOf(RUNS['fail-open'], { mode: 'real' });
  assert.equal(hops[0].verdict, 'error');
  assert.match(hops[0].label, /sidecar failed/);
});

test('hop shape: sanitize run keeps the outcome in kv and the reply hop notes masking', () => {
  const hops = hopsOf(RUNS.sanitize, { mode: 'mock' });
  const reply = hops.find((h) => h.kind === 'agent-reply');
  assert.match(reply.label, /masks the findings/);
  assert.equal(hops.at(-1).kv.find(([k]) => k === 'outcome')[1], 'sanitize');
});

test('hops are numbered 1..n without gaps', () => {
  for (const run of Object.values(RUNS)) {
    const hops = hopsOf(run, { mode: 'mock' });
    assert.deepEqual(hops.map((h) => h.n), hops.map((_, i) => i + 1));
  }
});

test('the mapper adds a field: the old run fields are byte-identical', () => {
  const run = structuredClone(RUNS.allow);
  const snapshot = JSON.stringify(run);
  hopsOf(run, { mode: 'mock' });
  assert.equal(JSON.stringify(run), snapshot);
});

test('every scripted scenario maps through the real service with valid hops', async () => {
  const service = createService({ sidecarUrl: 'http://127.0.0.1:7912', source: 'mock', fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
  for (const s of SCENARIOS) {
    for (const r of s.runs) {
      const { runs: [entry] } = await service.runCustom({
        requestText: r.requestText, upstreamText: r.upstreamText, caller: r.caller,
        failClosed: r.failClosed ?? true, timeoutMs: r.timeoutMs, sanitizeMode: 'off',
      });
      const hops = hopsOf(entry, { mode: 'mock' });
      assert.ok(hops.length >= 2, `${s.id}: hops present`);
      for (const h of hops) assert.deepEqual(validate(h, 'mock'), [], `${s.id} hop ${h.n} (${h.kind})`);
    }
  }
});
