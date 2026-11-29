import React from "react";
import ClaimTag from "./ClaimTag.jsx";
import Rules from "./Rules.jsx";
import { useDataProtection } from "../lib/dataProtection.js";

// "Custom rules" tab: paste your own gitleaks-format rules; one bad rule refuses the whole paste.
export default function RulesTab({ resetKey }) {
  const { h2, error } = useDataProtection({ resetKey });
  const fields = Array.isArray(h2?.fields) ? h2.fields : [];
  return (
    <div className="stack" data-testid="rules-tab">
      <section className="card" aria-labelledby="rules-intro-h">
        <div className="card-head"><h2 id="rules-intro-h">Your own gitleaks-format rules</h2><span className="badges"><ClaimTag tag="deck" /></span></div>
        <p>Ping's deck says "your own formats paste in unchanged". Here you paste rules in the gitleaks rule format; the key names are this app's reading of that format. One bad rule refuses the whole paste and nothing is added. Patterns are checked before they run and the pattern is never shown back.</p>
        {error && <p role="alert" className="error" data-testid="rules-error">{error}</p>}
      </section>

      <Rules h2={h2} resetKey={resetKey} />

      <section className="card" aria-labelledby="rules-claims-h">
        <div className="card-head"><h2 id="rules-claims-h">Where each field comes from</h2></div>
        <p className="fine">A console swagger name proves a field exists, not how it behaves. Nothing here was measured on our tenant.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Claim tags table, scrollable">
          <table data-testid="claims">
            <thead><tr><th scope="col">Field or claim</th><th scope="col">Source</th><th scope="col">Note</th></tr></thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f.id}><td>{f.field}</td><td><ClaimTag tag={f.tag} /></td><td>{f.note}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
