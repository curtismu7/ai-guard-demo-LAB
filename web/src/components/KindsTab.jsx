import React from "react";
import ClaimTag from "./ClaimTag.jsx";
import Findings from "./Findings.jsx";
import Inert from "./Inert.jsx";
import Kinds from "./Kinds.jsx";
import { useDataProtection } from "../lib/dataProtection.js";

const MAX_TEXT = 4000;

// "Data kinds" tab: personal-data kinds and secret detectors, with the deck's numbers beside the app's own.
export default function KindsTab({ config, onPiiKinds, onSecretsRail, thresholds, failClosed, resetKey, onRan }) {
  const { h2, error, text, setText, ran, busy, run } = useDataProtection({ resetKey, onRan });
  const numbers = Array.isArray(h2?.numbers) ? h2.numbers : [];
  const why = Array.isArray(h2?.whyItMatters) ? h2.whyItMatters : [];
  const sidecar = config?.sidecar;
  return (
    <div className="stack" data-testid="h2-tab">
      <section className="card" aria-labelledby="h2-intro-h">
        <div className="card-head"><h2 id="h2-intro-h">AIGuard data protection</h2><span className="badges"><ClaimTag tag="deck" /></span></div>
        <p>Ping's deck "ID4AI Workforce - H2 2026" (slides 50 and 53, release dated 2026-11-02) says AIGuard inspects content in and out, goes from 5 to 23 personal-data kinds, and ships maintained secret detectors. This tab lets you try the same ideas on this app's own small engine. Each field says where it comes from. Your own pasted rules live on the Custom rules tab; sealed prompt logging on the Sealed logging tab.</p>
        {error && <p role="alert" className="error" data-testid="h2-error">{error}</p>}
      </section>

      <section className="card" aria-labelledby="h2-num-h">
        <div className="card-head"><h2 id="h2-num-h">Ping's numbers, and this app's own</h2></div>
        <p className="fine">The left column is what Ping's deck says (not measured by us). The right column is computed now by this app's own engine: these are its illustrative examples, not Ping's sets and not a measure of the product.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Numbers table, scrollable">
          <table data-testid="numbers">
            <thead><tr><th scope="col">What</th><th scope="col">Ping says</th><th scope="col">This app ships</th></tr></thead>
            <tbody>
              {numbers.map((n) => (
                <tr key={n.id} data-testid={`num-${n.id}`}>
                  <th scope="row">{n.label}</th>
                  <td><strong>{n.ping}</strong> <ClaimTag tag={n.pingTag} />{n.pingNote && <span className="fine"> {n.pingNote}</span>}</td>
                  <td>{n.app === null ? <span className="fine">{n.appNote}</span> : <><strong>{n.app}</strong> <ClaimTag tag={n.appTag} /><span className="fine"> {n.appNote}</span></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Kinds h2={h2} sidecar={sidecar} onPiiKinds={onPiiKinds} onSecretsRail={onSecretsRail} />

      <section className="card" aria-labelledby="h2-try-h">
        <div className="card-head"><h2 id="h2-try-h">Try it through the gateway</h2><span className="badges"><ClaimTag tag="invented" /></span></div>
        <p className="fine">Type text and run it through the mock gateway and the sidecar with the settings above. What you type is masked before it is shown or logged. The decision uses the same thresholds as the first tab; a finding in a category without a slider (secrets, or your own rule's category) blocks at high.</p>
        <label htmlFor="h2-text">Prompt sent by the client</label>
        <textarea id="h2-text" dir="ltr" rows={3} maxLength={MAX_TEXT} value={text.requestText} onChange={(e) => setText({ ...text, requestText: e.target.value })} placeholder="A prompt with a personal-data value or a secret in it" />
        <label htmlFor="h2-reply">What the upstream answers (optional; sealed too when IncludeResponses is on)</label>
        <textarea id="h2-reply" dir="ltr" rows={2} maxLength={MAX_TEXT} value={text.upstreamText} onChange={(e) => setText({ ...text, upstreamText: e.target.value })} />
        <div className="row"><button type="button" className="btn primary" onClick={run} disabled={busy || !text.requestText.trim()} data-testid="h2-run">{busy ? "Running..." : "Run my text"}</button></div>
        {ran && (
          <p className="recorded" data-testid="h2-recorded">
            Decision <strong className={`verdict v-${ran.outcome}`}>{ran.outcome === "block" ? `BLOCK at ${ran.blockedAt}` : "ALLOW"}</strong>{" "}
            {ran.promptLog?.recorded ? <>Sealed as <code>{ran.promptLog.id}</code> under key <code><Inert text={ran.promptLog.kid} /></code>.</> : <span data-testid="h2-notrecorded">Not recorded: {ran.promptLog?.why ?? "prompt logging is off"}.</span>}
          </p>
        )}
        <Findings run={ran} thresholds={thresholds} failClosed={failClosed} />
      </section>

      <section className="card" aria-labelledby="h2-why-h">
        <div className="card-head"><h2 id="h2-why-h">Why it matters</h2><span className="badges"><ClaimTag tag="deck" /></span></div>
        <p className="fine">Challenge, technical and business value as Ping's deck words them. </p>
        {why.map((w) => (
          <div key={w.id} className="limit" data-testid={`why-${w.id}`}>
            <h3>{w.title}</h3>
            <p><strong>Challenge.</strong> {w.challenge}</p>
            <p><strong>Technical.</strong> {w.technical}</p>
            <p><strong>Business.</strong> {w.business}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
