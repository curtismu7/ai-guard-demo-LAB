import { useEffect, useState } from "react";
import AgentColumn from "../agent-run/AgentColumn.jsx";
import EvidenceColumn from "../agent-run/EvidenceColumn.jsx";
import AgentRunLayout from "../agent-run/AgentRunLayout.jsx";
import useRevealedHops from "../agent-run/useRevealedHops.js";
import { nowOf } from "../agent-run/nowLine.js";
import { governanceOf } from "../agent-run/governance.js";
import { Json } from "../components/JsonPane.jsx";
import * as api from "../lib/api.js";

// The Agent run tab (runner pattern): pick a scenario, press Run, the evidence column draws the run's
// hops live. The reply is derived from the run — nothing the engine did not produce.

// What the hops say, word for word from the run's own fields.
function replyOf(result) {
  const run = result.runs[0];
  if (!run) return null;
  const verdict = run.hops?.find((h) => h.kind === "verdict");
  const outcome = run.outcome === "block" ? "DENY" : run.outcome === "sanitize" ? "HOLD" : "PERMIT";
  const failed = run.stages?.find((s) => s.stage === "request" && !s.sidecar?.ok);
  let who = "Gateway";
  let text;
  if (failed) {
    who = "Sidecar";
    text = failed.sidecar.error === "sidecar_timeout"
      ? `The guardrail did not answer inside the timeout, so the gateway ${run.outcome === "block" ? "blocked the request" : "let the request through, unchecked"}.`
      : `The guardrail failed (${failed.sidecar.error}), so the gateway ${run.outcome === "block" ? "blocked the request" : "let the request through, unchecked"}.`;
  } else if (verdict) {
    text = verdict.label;
  } else {
    text = "Done.";
  }
  return { who, outcome, text };
}

export default function AgentRunTab({ scenarios, theme, onRan, resetKey }) {
  const [result, setResult] = useState(null);
  const [runKey, setRunKey] = useState(0);
  const [turns, setTurns] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState(null);
  const gen = useRefSafe();
  const info = api.infoCache?.();
  const mode = info?.source === "real" ? "real" : "mock";

  const live = useRevealedHops({ hops: result?.runs?.[0]?.hops ?? [], runKey });
  useEffect(() => { if (live.last) setSelected(live.last.n); }, [live.revealed, runKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const runScenario = async (s) => {
    if (busy) return;
    const myGen = gen.next();
    setBusy(true); setChosen(s);
    const id = Date.now();
    setTurns((t) => [...t, { id, you: `Run: ${s.title}`, working: true }]);
    setSelected(null);
    try {
      const res = await api.runScenario(s.id);
      if (gen.current !== myGen) return; // Reset happened while running: drop the result
      setResult(res); setRunKey((k) => k + 1);
      setTurns((t) => t.map((x) => (x.id === id ? { id, you: `Run: ${s.title}`, ...replyOf(res), governance: governanceOf(res.runs?.[0]?.hops ?? []) } : x)));
      onRan?.();
    } catch (e) {
      if (gen.current !== myGen) return;
      setTurns((t) => t.map((x) => (x.id === id ? { id, you: `Run: ${s.title}`, who: "Lab", outcome: "DENY", text: e?.message || "The run failed." } : x)));
    } finally {
      if (gen.current === myGen) setBusy(false);
    }
  };

  const last = turns[turns.length - 1];
  const reply = live.done && result ? replyOf(result) : null;
  return (
    <AgentRunLayout
      agent={<AgentColumn
        agent={{ initials: "AG", name: "Guard agent", actingFor: "the gateway's guardrail" }}
        now={nowOf(live)}
        status={busy || live.playing ? "running" : reply ? (reply.outcome === "DENY" ? "refused" : "done") : "ready"}
        starter={{ title: "One call through the guard", blurb: "Pick a scenario and press Run. The evidence column draws every hop the gateway makes: the check, the forward, the verdict." }}
        turns={turns}
        scrollKey={last?.id}
        chips={{ label: "Scenarios", items: scenarios.map((s) => ({ id: s.id, text: s.title, pressed: chosen?.id === s.id, onPick: () => runScenario(s) })) }}
        composer={{ kind: "run", label: "Run scenario", running: busy || live.playing, disabled: busy || live.playing, onSubmit: () => runScenario(chosen ?? scenarios[0]) }} />}
      evidence={<EvidenceColumn
        hops={result?.runs?.[0]?.hops ?? []} shown={live.shown} started={live.revealed > 0} selected={selected} onSelect={setSelected} onCloseDetail={() => setSelected(null)}
        working={busy || live.playing} JsonView={Json} onReplay={live.replay} saveTurns={turns.slice(-1)}
        count={result ? `${result.title} · ${result.runs?.[0]?.hops?.length ?? 0} hops · ${mode === "real" ? "REAL sidecar" : "MOCK engine"}` : undefined}
        decision={reply && { outcome: reply.outcome, text: reply.text }} />}
    />
  );
}

// A generation counter that survives StrictMode double effects: a run finishing after Reset is dropped.
function useRefSafe() {
  const [ref] = useState(() => ({ current: 0 }));
  return { next: () => ++ref.current, get current() { return ref.current; } };
}
