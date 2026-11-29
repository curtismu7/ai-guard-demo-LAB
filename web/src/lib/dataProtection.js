import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "../lib/api.js";

// Shared data for the three Data protection tabs (personal-data kinds, custom rules, sealed logging).
// One loader, one "try it through the gateway" run function; each tab renders its own panels.
const list = (v) => (Array.isArray(v) ? v : []);

export function useDataProtection({ resetKey, onRan }) {
  const [h2, setH2] = useState(null);
  const [error, setError] = useState("");
  const [text, setText] = useState({ requestText: "", upstreamText: "" });
  const [ran, setRan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [logSignal, setLogSignal] = useState(0);
  const seq = useRef(0);

  const load = useCallback(() => {
    const n = (seq.current += 1);
    api.getH2().then((d) => { if (n === seq.current) { setH2(d); setError(""); } }).catch((e) => { if (n === seq.current) setError(e?.message || "Could not load the data protection content."); });
  }, []);
  useEffect(() => { load(); setRan(null); }, [load, resetKey]);

  const run = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const c = { requestText: text.requestText };
      if (text.upstreamText) c.upstreamText = text.upstreamText;
      const res = await api.runCustom(c);
      setRan(res.runs[0]); setLogSignal((s) => s + 1); onRan?.();
    } catch (e) { setError(e?.message || "The run failed."); } finally { setBusy(false); }
  };

  return { h2: list(h2) && h2, error, text, setText, ran, busy, logSignal, run };
}
