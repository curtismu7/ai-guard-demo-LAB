import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ChatPanel from "../chat-agent/ChatPanel.jsx";
import EvidenceColumn from "../agent-run/EvidenceColumn.jsx";
import AgentRunLayout from "../agent-run/AgentRunLayout.jsx";
import useRevealedHops from "../agent-run/useRevealedHops.js";
import { nowOf } from "../agent-run/nowLine.js";
import { Json } from "../components/JsonPane.jsx";
import * as api from "../lib/api.js";

// One conversation, one execution path: typed text and every starter use this same ask(text).
// The pinned ChatPanel owns its transcript; the existing evidence remains in its own column.
export default function AgentRunTab({ scenarios, mode = "mock", onRan, resetKey }) {
  const [result, setResult] = useState(null);
  const [runKey, setRunKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [pickedPrompt, setPickedPrompt] = useState("");
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null);
  const [hasConversation, setHasConversation] = useState(false);
  const [restoreBusyInput, setRestoreBusyInput] = useState("");
  const [meta, setMeta] = useState(() => ({ mode, agent: { configured: null } }));
  const generation = useRef(0);
  const restorePending = useRef(false);
  const initialRender = useRef(true);
  const agentRef = useRef(null);
  const live = useRevealedHops({ hops: result?.runs?.[0]?.hops ?? [], runKey });
  useEffect(() => { if (live.last) setSelected(live.last.n); }, [live.revealed, runKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let alive = true;
    setMeta({ mode, agent: { configured: null } });
    api.getChatMeta().then((m) => { if (alive) setMeta(m); }).catch(() => { if (alive) setMeta({ mode, agent: { configured: null } }); });
    return () => { alive = false; };
  }, [mode]);
  useLayoutEffect(() => {
    if (restorePending.current) {
      restorePending.current = false;
      const input = agentRef.current?.querySelector('[data-testid="chat-input"]');
      if (input && input.value !== restoreBusyInput) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, restoreBusyInput);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        if (input.value !== restoreBusyInput) { restorePending.current = true; return; }
      }
      setRestoreBusyInput("");
    }
  }, [busy, restoreBusyInput]);
  useEffect(() => {
    if (initialRender.current) { initialRender.current = false; return; }
    generation.current += 1;
    setResult(null); setRunKey((k) => k + 1); setReply(null); setHasConversation(false); setBusy(false); busyRef.current = false; setSelected(null); setPickedPrompt("");
  }, [mode, resetKey]);

  const ask = async (text, history = []) => {
    if (busyRef.current) {
      // The pinned panel clears an overlapping draft. Its DOM value is authoritative and its
      // disabled submit control is not; preserve the draft instead of discarding the visitor's words.
      const input = agentRef.current?.querySelector('[data-testid="chat-input"]');
      input?.setAttribute("value", String(text));
      restorePending.current = true;
      return { error: true, text: "The agent is already running a scenario.", restore: true };
    }
    busyRef.current = true;
    const myGen = generation.current;
    setBusy(true); setSelected(null); setHasConversation(true);
    window.dispatchEvent(new CustomEvent("aidemo:run-start"));
    let ok = false;
    try {
      const out = await api.askAgent(text, history);
      if (generation.current !== myGen) return { cleared: true, text: "The run was cleared by Reset." };
      // Accept both normalized Mock/Real responses and the shared loop's steps[].run shape.
      const res = out.result ?? out.steps?.find((s) => s?.kind === "tool" && Array.isArray(s.run?.runs))?.run;
      if (res?.runs?.[0]) {
        const r = res.runs[0];
        setResult(res); setRunKey((k) => k + 1);
        setReply({ outcome: r.outcome === "block" ? "DENY" : r.outcome === "sanitize" ? "HOLD" : "PERMIT", text: out.reply });
        await onRan?.(); ok = true;
      } else setReply({ outcome: null, text: out.reply, noVerdict: true });
      // A non-scenario reply is not a guardrail run; never satisfy Story's run-done trigger with it.
      if (ok) window.dispatchEvent(new CustomEvent("aidemo:run-end", { detail: { ok: true } }));
      return { ...out, text: out.reply };
    } catch (e) {
      if (generation.current !== myGen) return { cleared: true, text: "The run was cleared by Reset." };
      setReply({ outcome: null, text: e?.message || "The run failed.", error: true });
      window.dispatchEvent(new CustomEvent("aidemo:run-end", { detail: { ok: false } }));
      return { error: true, text: e?.message || "The run failed." };
    } finally { if (generation.current === myGen) { busyRef.current = false; setBusy(false); } }
  };

  return (
    <AgentRunLayout
      agent={<div ref={agentRef} className="agentcol lab-chat" aria-label="Guard agent" data-testid="agent-column">
        <header className="agentcol__head"><span className="avatar avatar--agent" aria-hidden="true">AG</span><p className="agentcol__who"><b>Guard agent</b> acting for the gateway's guardrail</p></header>
        {!hasConversation && <div className="chat-agent__msg chat-agent__msg--agent lab-chat__greeting" data-testid="chat-greeting"><span className="chat-agent__who">Agent</span><div className="chat-agent__body"><p>Hi — ask me to run a scenario, such as a benign request or direct injection, and I’ll show the gateway’s evidence.</p></div></div>}
        {nowOf(live) && <p className="agentcol__now" data-testid="now-line">{nowOf(live).text}</p>}
        <ChatPanel key={`${mode}-${resetKey}`} mode={mode} meta={meta} starters={scenarios.map((s) => s.title)} onSend={ask}
          note={{ mock: "SIMULATED agent. No model is called: it maps your words to a scenario, runs the same guardrail engine, and quotes the result and its evidence.", real: "REAL agent. Messages use the configured model; each scenario runs the configured sidecar and returns its own evidence." }} />
        <div className="lab-chat__prompts">
          <label htmlFor="guard-all-prompts">All prompts</label>
          <select id="guard-all-prompts" data-testid="all-prompts" value={pickedPrompt} disabled={busy || live.playing} onChange={(e) => {
            const text = e.target.value;
            setPickedPrompt(text);
            if (!text) return;
            const input = agentRef.current?.querySelector('[data-testid="chat-input"]');
            const form = agentRef.current?.querySelector("form");
            if (!input || !form) return;
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
            input.dispatchEvent(new Event("input", { bubbles: true }));
            setTimeout(() => form.requestSubmit(), 0);
          }}>
            <option value="">All prompts…</option>
            {scenarios.map((s) => <option key={s.id} value={s.title}>{s.title}</option>)}
          </select>
          <p>Try one above, or choose from all prompts. The chat sends your words; the gateway's evidence appears beside it.</p>
        </div>
      </div>}
      evidence={<EvidenceColumn hops={result?.runs?.[0]?.hops ?? []} shown={live.shown} started={live.revealed > 0} selected={selected} onSelect={setSelected} onCloseDetail={() => setSelected(null)}
        working={busy || live.playing} JsonView={Json} onReplay={live.replay} onSkip={live.skip} saveTurns={reply ? [{ id: runKey, you: result?.title, text: reply.text }] : []}
        count={result ? `${result.title} · ${result.runs?.[0]?.hops?.length ?? 0} hops · ${mode === "real" ? "REAL sidecar" : "MOCK engine"}` : undefined}
        decision={reply && !reply.noVerdict && !reply.cleared && !reply.error ? { outcome: reply.outcome, text: reply.text } : null} />}
    />
  );
}
