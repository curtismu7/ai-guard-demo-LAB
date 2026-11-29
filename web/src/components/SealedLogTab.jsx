import React from "react";
import ClaimTag from "./ClaimTag.jsx";
import Findings from "./Findings.jsx";
import Inert from "./Inert.jsx";
import PromptLog from "./PromptLog.jsx";
import { useDataProtection } from "../lib/dataProtection.js";

const MAX_TEXT = 4000;

// "Sealed logging" tab: prompt logging sealed to an X25519 key the page holds; the server has no decrypt code.
export default function SealedLogTab({ thresholds, failClosed, keyring, setKeyring, resetKey, onRan }) {
  const { h2, error, text, setText, ran, busy, logSignal, run } = useDataProtection({ resetKey, onRan });
  return (
    <div className="stack" data-testid="sealed-log-tab">
      <section className="card" aria-labelledby="seal-intro-h">
        <div className="card-head"><h2 id="seal-intro-h">Prompt logging sealed to your key</h2><span className="badges"><ClaimTag tag="deck" /></span></div>
        <p>Ping's deck says prompts can be retained encrypted with a public key you supply, the vendor never holding the private half. Here the server seals each run to your X25519 public key; it has no decrypt code and refuses a private key. You open a record in the page with the private half, which lives in memory only. The envelope format is this app's own.</p>
        {error && <p role="alert" className="error" data-testid="seal-error">{error}</p>}
      </section>

      <PromptLog keyring={keyring} setKeyring={setKeyring} resetKey={resetKey} signal={logSignal} limits={h2?.limits?.promptLog} />

      <section className="card" aria-labelledby="seal-try-h">
        <div className="card-head"><h2 id="seal-try-h">Try it through the gateway</h2><span className="badges"><ClaimTag tag="invented" /></span></div>
        <p className="fine">Type text and run it through the mock gateway and the sidecar. A run is sealed to your key when prompt logging is enabled above; who and what was decided stay in the clear.</p>
        <label htmlFor="seal-text">Prompt sent by the client</label>
        <textarea id="seal-text" dir="ltr" rows={3} maxLength={MAX_TEXT} value={text.requestText} onChange={(e) => setText({ ...text, requestText: e.target.value })} placeholder="A prompt to seal" />
        <label htmlFor="seal-reply">What the upstream answers (optional; sealed too when IncludeResponses is on)</label>
        <textarea id="seal-reply" dir="ltr" rows={2} maxLength={MAX_TEXT} value={text.upstreamText} onChange={(e) => setText({ ...text, upstreamText: e.target.value })} />
        <div className="row"><button type="button" className="btn primary" onClick={run} disabled={busy || !text.requestText.trim()} data-testid="seal-run">{busy ? "Running..." : "Run my text"}</button></div>
        {ran && (
          <p className="recorded" data-testid="seal-recorded">
            Decision <strong className={`verdict v-${ran.outcome}`}>{ran.outcome === "block" ? `BLOCK at ${ran.blockedAt}` : "ALLOW"}</strong>{" "}
            {ran.promptLog?.recorded ? <>Sealed as <code>{ran.promptLog.id}</code> under key <code><Inert text={ran.promptLog.kid} /></code>.</> : <span data-testid="seal-notrecorded">Not recorded: {ran.promptLog?.why ?? "prompt logging is off"}.</span>}
          </p>
        )}
        <Findings run={ran} thresholds={thresholds} failClosed={failClosed} />
      </section>
    </div>
  );
}
