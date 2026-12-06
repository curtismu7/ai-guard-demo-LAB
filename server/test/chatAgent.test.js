// The shared agent loop's tests: run here (node --test shared/chat-agent/*.test.mjs, a glob).
// The Anthropic SDK is stubbed with an in-process fake Messages API, so no key, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentConfig, turn, clipHistory, AgentError, AGENT_LIMITS, DEFAULT_AGENT_MODEL } from '../src/chatAgent.js';

// --- an in-process fake of the Messages API ------------------------------------------------
// ESM namespaces cannot be mutated, so the loop under test takes the SDK constructor via opts.sdk:
// the test passes the fake in place of Anthropic (chatAgent.turn's only SDK touchpoint).
function fakeAnthropic(script) {
  let n = 0;
  class FakeMessages {
    async create(params) {
      const step = script[Math.min(n++, script.length - 1)];
      if (typeof step === 'function') return step(params);
      return step;
    }
  }
  return { messages: new FakeMessages(), callCount: () => n };
}

const withFake = async (script, fn) => {
  const fake = fakeAnthropic(script);
  const FakeClient = class { constructor() { this.messages = fake.messages; } };
  await fn(fake, FakeClient);
};

const TOOL = { name: 'lab_tool', description: 'The lab tool.', input_schema: { type: 'object', properties: {} }, run: async () => ({ ok: true }) };
const ENV = { TI_ANTHROPIC_API_KEY: 'sk-test-DO-NOT-LEAK' };

test('agentConfig: honest without a key, configured with one, never the key itself', () => {
  const off = agentConfig({}, { envPrefix: 'TI' });
  assert.equal(off.configured, false);
  assert.match(off.reason, /TI_ANTHROPIC_API_KEY/);
  assert.equal(off.model, DEFAULT_AGENT_MODEL);
  const on = agentConfig(ENV, { envPrefix: 'TI' });
  assert.equal(on.configured, true);
  assert.equal(on.model, DEFAULT_AGENT_MODEL);
  assert.ok(!JSON.stringify(on).includes('sk-test'));
  assert.equal(agentConfig({ TI_AGENT_MODEL: 'not a model id!' }, { envPrefix: 'TI' }).model, DEFAULT_AGENT_MODEL, 'a hostile model id falls back');
});

test('clipHistory: count, bytes, and the leading user rule', () => {
  const big = Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `m${i}` }));
  const clipped = clipHistory(big);
  assert.ok(clipped.length <= AGENT_LIMITS.historyMessages);
  assert.equal(clipped[0].role, 'user');
  const fat = [{ role: 'user', text: 'x'.repeat(20000) }, { role: 'assistant', text: 'y' }, { role: 'user', text: 'last' }];
  const c2 = clipHistory(fat, { historyBytes: 500 });
  assert.equal(c2.at(-1).content[0].text, 'last');
  assert.ok(c2.length <= 2);
});

test('turn: a plain text answer comes back with no steps; a tool call runs the lab tool and feeds the result', async () => {
  await withFake([{ content: [{ type: 'text', text: 'Hello.' }] }], async (_fake, FakeClient) => {
    const out = await turn({ message: 'hi', history: [] }, { env: ENV, envPrefix: 'TI', runTool: TOOL, system: 'sys', sdk: FakeClient });
    assert.equal(out.reply, 'Hello.');
    assert.deepEqual(out.steps, []);
  });
  let seenArgs;
  await withFake([
    { content: [{ type: 'tool_use', id: 't1', name: 'lab_tool', input: { x: 1 } }] },
    { content: [{ type: 'text', text: 'Done.' }] },
  ], async (_fake, FakeClient) => {
    const tool = { ...TOOL, run: async (args) => { seenArgs = args; return { ok: true, verdict: 'accepted' }; } };
    const out = await turn({ message: 'run it' }, { env: ENV, envPrefix: 'TI', runTool: tool, system: 'sys', sdk: FakeClient });
    assert.deepEqual(seenArgs, { x: 1 });
    assert.equal(out.reply, 'Done.');
    assert.equal(out.steps.length, 1);
    assert.equal(out.steps[0].run.verdict, 'accepted');
  });
});

test('turn: an unknown tool name and a lab refusal are tool_result errors, not crashes', async () => {
  await withFake([
    { content: [{ type: 'tool_use', id: 't1', name: 'other_tool', input: {} }] },
    { content: [{ type: 'text', text: 'ok.' }] },
  ], async (_fake, FakeClient) => {
    const out = await turn({ message: 'go' }, { env: ENV, envPrefix: 'TI', runTool: TOOL, system: 'sys', sdk: FakeClient });
    assert.equal(out.reply, 'ok.');
  });
  await withFake([
    { content: [{ type: 'tool_use', id: 't1', name: 'lab_tool', input: {} }] },
    { content: [{ type: 'text', text: 'reported.' }] },
  ], async (_fake, FakeClient) => {
    const tool = { ...TOOL, run: async () => { throw new AgentError(400, 'bad_tool_args', 'no such issuer'); } };
    const out = await turn({ message: 'go' }, { env: ENV, envPrefix: 'TI', runTool: tool, system: 'sys', sdk: FakeClient });
    assert.equal(out.reply, 'reported.');
    assert.equal(out.steps[0].labError, 'bad_tool_args');
  });
});

test('turn: without a key -> 503 agent_not_configured; empty/long message -> 400 bad_message', async () => {
  await assert.rejects(
    () => turn({ message: 'hi' }, { env: {}, envPrefix: 'TI', runTool: TOOL }),
    (e) => e instanceof AgentError && e.status === 503 && e.code === 'agent_not_configured',
  );
  await assert.rejects(
    () => turn({ message: '   ' }, { env: ENV, envPrefix: 'TI', runTool: TOOL }),
    (e) => e instanceof AgentError && e.status === 400 && e.code === 'bad_message',
  );
  await assert.rejects(
    () => turn({ message: 'x'.repeat(5000) }, { env: ENV, envPrefix: 'TI', runTool: TOOL }),
    (e) => e instanceof AgentError && e.status === 400 && e.code === 'bad_message',
  );
});

test('turn: the tool-call limit stops the loop with an honest stopped line', async () => {
  let calls = 0;
  const script = Array.from({ length: AGENT_LIMITS.modelCalls }, () => ({ content: [{ type: 'tool_use', id: `t${++calls}`, name: 'lab_tool', input: {} }] }));
  await withFake(script, async (_fake, FakeClient) => {
    const tool = { ...TOOL, run: async () => ({ ok: true }) };
    const out = await turn({ message: 'go' }, { env: ENV, envPrefix: 'TI', runTool: tool, system: 'sys', sdk: FakeClient });
    assert.equal(out.stopped, 'tool-limit');
    assert.ok(out.steps.length <= AGENT_LIMITS.toolCalls);
  });
});
