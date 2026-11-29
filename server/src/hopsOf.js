// Map this lab's runs to demo-hop/1 hops (shared/hop-detail contract) for the Agent run tab.
// Same decisions, same text as the existing UI shows; nothing invented. The old `runs` fields are untouched.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { enrichHop } from './hopDetail.mjs';

const catalog = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'hopDetail-catalog.json'), 'utf8'));

const VERDICT_OF = {
  allow: 'ok',
  sanitize: 'ok', // sanitize is an obligation-shaped outcome; the gateway forwarded after masking. kv carries it.
  block: 'deny',
};

const REASON_TEXT = {
  no_findings: 'No findings, so the gateway allows.',
  threshold_met: 'A finding is at or above its block threshold, so the gateway blocks.',
  alert_only_below_threshold: 'Findings are below their thresholds; the gateway allows and raises an alert.',
  alert_only_not_enforcing: 'This key observes only; the gateway allows and raises an alert.',
  sidecar_error_fail_closed: 'The sidecar failed and Fail Closed is on, so the gateway blocks.',
  sidecar_error_fail_open: 'The sidecar failed and Fail Closed is off, so the gateway allows, unchecked.',
  guardrail_disabled: 'This key has no guardrail, so the text is never inspected.',
};

const verdictOf = (stage) => (!stage.sidecar.ok && stage.decision === 'allow' ? 'error' : VERDICT_OF[stage.decision] ?? 'ok');
const reasonText = (r) => REASON_TEXT[r] ?? r ?? '';

function stageHop(run, stage, n, { tokens }) {
  const sidecar = stage.sidecar ?? { ok: false, error: 'no inspection' };
  const failed = !sidecar.ok;
  const reqText = stage.unit?.text ?? '';
  const kind = 'gateway-check';
  const narrative = stage.stage === 'request'
    ? `The client's text goes to the guardrail (request direction): ${failed ? `sidecar failed (${sidecar.error})` : `${stage.evaluations?.length ?? 0} finding(s) in ${sidecar.latencyMs} ms`}.`
    : `The upstream's answer goes to the guardrail (response direction): ${failed ? `sidecar failed (${sidecar.error})` : `${stage.evaluations?.length ?? 0} finding(s) in ${sidecar.latencyMs} ms`}.`;
  return enrichHop({
    n,
    kind,
    label: narrative,
    from: stage.stage === 'request' ? 'page' : 'api',
    to: 'gateway',
    verdict: verdictOf(stage),
    mock: tokens === 'raw',
    request: { method: 'POST', url: '/inspect', body: { direction: stage.stage, text: reqText } },
    response: failed
      ? { status: null, error: sidecar.error }
      : { status: sidecar.status ?? 200, body: { findings: stage.evaluations ?? [] } },
  }, catalog, {
    kv: [
      ['decision', stage.decision === 'block' ? 'BLOCK' : stage.decision === 'sanitize' ? 'SANITIZE' : 'ALLOW'],
      ['reason', reasonText(stage.reason)],
      ['sidecar latency', `${sidecar.latencyMs} ms`],
      ['findings', String(stage.evaluations?.length ?? 0)],
      ...(stage.alert ? [['alert', 'raised']] : []),
    ],
    stages: [
      { name: 'sidecar', result: failed ? 'fail' : 'pass', note: failed ? sidecar.error : `${sidecar.latencyMs} ms` },
      { name: 'thresholds', result: stage.decision === 'block' ? 'pass' : 'pass', note: reasonText(stage.reason) },
    ],
    decision: { outcome: stage.decision === 'block' ? 'DENY' : 'PERMIT', by: 'gateway thresholds', reasons: [reasonText(stage.reason)] },
  }, { tokens });
}

// hopsOf(run, { mode }) — the mapper the Agent run tab reads. `mode` 'mock' keeps mock tokens raw.
export function hopsOf(run, { mode = 'mock' } = {}) {
  const tokens = mode === 'mock' ? 'raw' : 'redact';
  const hops = [];
  let n = 0;
  const stages = Array.isArray(run.stages) ? run.stages : [];
  const request = stages.find((s) => s.stage === 'request');
  const upstream = stages.find((s) => s.stage === 'upstream');
  const response = stages.find((s) => s.stage === 'response');

  if (request) hops.push(stageHop(run, request, (n += 1), { tokens }));

  if (upstream) {
    const skipped = Boolean(upstream.skipped);
    hops.push(enrichHop({
      n: (n += 1),
      kind: 'agent-reply',
      label: skipped
        ? 'The upstream is never called, so it never sees the text.'
        : request?.decision === 'sanitize'
          ? `The gateway masks the findings and forwards (${upstream.chars} characters); the upstream answers.`
          : `The gateway forwards to the upstream, which answers (${upstream.chars} characters).`,
      from: 'gateway',
      to: 'api',
      verdict: skipped ? 'skip' : 'ok',
      mock: tokens === 'raw',
      request: skipped ? {} : { method: 'POST', url: '/upstream', body: { chars: upstream.chars } },
      response: skipped ? {} : { status: 200, body: { chars: upstream.chars } },
    }, catalog, {
      kv: [['skipped', skipped ? 'yes' : 'no'], ['answer length', `${upstream.chars ?? 0} characters`]],
    }, { tokens }));
  }

  if (response && !response.skipped) hops.push(stageHop(run, response, (n += 1), { tokens }));

  // The verdict hop: what the gateway finally did. Always present, even for a refused or errored run.
  const blockedAt = run.blockedAt ?? null;
  hops.push(enrichHop({
    n: (n += 1),
    kind: 'verdict',
    label: `Decision ${run.outcome === 'block' ? `BLOCK at ${blockedAt}` : run.outcome === 'sanitize' ? 'SANITIZE' : 'ALLOW'}: ${reasonText(run.reason)}`,
    from: 'gateway',
    to: 'page',
    verdict: run.outcome === 'block' ? 'deny' : 'ok',
    mock: tokens === 'raw',
    request: {},
    response: { status: 200, body: { outcome: run.outcome, blockedAt, reason: run.reason } },
  }, catalog, {
    kv: [
      ['outcome', run.outcome === 'block' ? `BLOCK at ${blockedAt}` : run.outcome],
      ['reason', reasonText(run.reason)],
      ['expectation met', run.expectationMet === null || run.expectationMet === undefined ? 'n/a' : run.expectationMet ? 'yes' : 'no'],
    ],
    decision: { outcome: run.outcome === 'block' ? 'DENY' : 'PERMIT', by: 'gateway', reasons: [reasonText(run.reason)] },
  }, { tokens }));

  return hops;
}
