// Mock chat is a deterministic interpreter over the existing scenario engine, never a model.
import { SCENARIOS, listScenarios, scenarioById } from './scenarios.js';

export const MAX_TEXT = 2000;
export const HELP = 'Try one of the scenarios below. You can ask for a benign request, direct injection, PII in a request or response, per-key A2A checks, a sidecar outage or timeout, or the slow sidecar.';

const aliases = {
  benign: ['benign', 'allowed', 'allow', 'normal', 'safe request'],
  'direct-injection': ['direct injection', 'direct prompt injection', 'injection', 'jailbreak', 'blocked prompt'],
  'paraphrased-injection': ['paraphrased', 'paraphrase', 'missed injection', 'stand-in miss'],
  'false-positive': ['false positive', 'false alarm', 'benign flagged'],
  'pii-request': ['pii request', 'pii in a request', 'card', 'request pii'],
  'pii-response': ['pii response', 'pii in a response', 'leak', 'response pii'],
  'a2a-per-key': ['a2a', 'per key', 'per-key', 'payments', 'research agent'],
  'outage-502': ['outage', '502', 'sidecar error', 'fail closed', 'fail open'],
  'outage-timeout': ['timeout', 'hung sidecar'],
  'slow-sidecar': ['slow sidecar', 'slow answer'],
};
const fold = (text) => String(text).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function scenarioForMessage(message) {
  if (typeof message !== 'string' || !message.trim() || message.length > MAX_TEXT) return null;
  const text = fold(message);
  if (/^(help|what can you do|list scenarios|show scenarios)$/.test(text) || !text) return null;
  let best = null; let bestLength = 0; let tied = false;
  for (const s of SCENARIOS) {
    for (const phrase of [s.id, s.title, ...(aliases[s.id] ?? [])]) {
      const candidate = fold(phrase);
      if (text === candidate || text.includes(candidate)) {
        if (candidate.length > bestLength) { best = s; bestLength = candidate.length; tied = false; }
        else if (candidate.length === bestLength && best?.id !== s.id) tied = true;
      }
    }
  }
  return tied ? null : best;
}
export const mockChat = async (service, message) => {
  if (typeof message !== 'string' || !message.trim()) return { mode: 'mock', reply: HELP };
  if (message.length > MAX_TEXT) return { mode: 'mock', reply: HELP };
  const scenario = scenarioForMessage(message);
  if (!scenario) return { mode: 'mock', reply: HELP };
  const result = await service.runScenario(scenario.id);
  const run = result.runs[0];
  const decisions = run.hops?.filter((h) => h.kind === 'verdict').map((h) => h.label) ?? [];
  const reply = `${scenario.title}: ${result.runs.map((r) => `${r.label} — ${r.outcome === 'block' ? `BLOCK at ${r.blockedAt}` : r.outcome.toUpperCase()} (${r.reason})`).join('; ')}. ${decisions.join(' ')} Evidence: Sequence, raw requests and responses, and the decision log.`;
  return { mode: 'mock', reply, result, run: { ok: result.runs.every((r) => r.outcome !== 'block'), headline: result.runs.every((r) => r.outcome !== 'block') ? 'ALLOWED' : 'REFUSED', detail: `${scenario.title}; evidence shown beside the chat.` } };
};
export const scenarioChoices = () => listScenarios();
export const scenarioByPrompt = (text) => scenarioForMessage(text) ?? scenarioById(text);
