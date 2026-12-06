import React, { useCallback, useEffect, useRef, useState } from "react";
import ShelfLink from "./components/ShelfLink.jsx";
import VerifyMark from "./components/VerifyMark.jsx";
// Opened from Customer Agent LAB (UC-LEARN11 routes here): strip + header Back only; no scenario or vertical is preselected.
import ReturnLink from "./return-link/ReturnLink.jsx";
import * as api from "./lib/api.js";
import { buildSteps } from "./lib/model.js";
import { Demo, StandIn } from "./components/Badges.jsx";
import Story from "./components/Story.jsx";
import { setPresenter, initPresenter, usePresenter } from "./presenter.js";
import TopMenu from "./top-menu/TopMenu.jsx";
import HelpDialog from "./help-dialog/HelpDialog.jsx";
import { HELP_SECTIONS } from "./helpContent";
import Diagram from "./components/Diagram.jsx";
import Exchange from "./components/Exchange.jsx";
import Findings from "./components/Findings.jsx";
import Thresholds from "./components/Thresholds.jsx";
import Outage from "./components/Outage.jsx";
import StandInPanel from "./components/StandInPanel.jsx";
import Log from "./components/Log.jsx";
import { SecondLayer, Compliance, Behaviour } from "./components/Governance.jsx";
import Inert from "./components/Inert.jsx";
import TalkTrack from "./components/TalkTrack.jsx";
import ModeModal from "./mode-modal/ModeModal.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import KindsTab from "./components/KindsTab.jsx";
import RulesTab from "./components/RulesTab.jsx";
import SealedLogTab from "./components/SealedLogTab.jsx";
import AppsTab from "./components/AppsTab.jsx";
import RegistryTab from "./components/RegistryTab.jsx";
import AgentRunTab from "./components/AgentRunTab.jsx";
import { applyFontSize } from "./top-menu/TopMenu.jsx";
import "./chat-agent/chat-agent.css";
import StoryToggle, { storyKey, readView } from "./story/StoryToggle.jsx";
import { getWorkspaceId } from "./lib/workspace.js";

const THEME_KEY = "ai-guard-theme";
const FONT_KEY = "ai-guard-font-size";
const STORY_PREFIX = "ai-guard-demo";
// The Real-or-mock modal's lines (it replaced the long simulation banner). Hosted is Mock only, so it has its own Mock line; until /api/info answers, or if it fails, the mode is not known and nothing shows (mode={null}).
const MODE_LINES = {
  mock: "Everything on this page is simulated: a mock gateway and a deterministic keyword stand-in for the detector, not a real classifier. No tenant, no network, no credentials; the one exception is the optional PingOne Protect check, which shows a real risk result only if you configure it.",
  hosted: "Hosted and simulated: every decision here is synthetic and the detector is a keyword stand-in. Your workspace is private to this browser tab and held in memory only.",
  real: "Calls go to the external sidecar set by AI_GUARD_SIDECAR_URL, and the findings come from it. The gateway, its keys and the scenarios are still this demo's; the try-a-call pane also shows a PingOne Protect behavioral-risk evaluation when the lab is configured for it.",
};
const StoryRoot = React.lazy(() => import("./StoryRoot.jsx"));
const readTheme = () => {
  try { const t = localStorage.getItem(THEME_KEY); if (t === "dark" || t === "light" || t === "auto") return t; } catch { /* storage blocked */ }
  return "auto";
};
const MAX_TEXT = 4000;
const TABS = [["agent", "Agent run"], ["demo", "Sidecar demo"], ["apps", "Agentic Apps"], ["registry", "Agent Registry"], ["kinds", "Data kinds"], ["rules", "Custom rules"], ["seal", "Sealed logging"]];

export default function App() {
  const [theme, setTheme] = useState(readTheme);
  const [fontSize, setFontSize] = useState(() => { try { return localStorage.getItem(FONT_KEY) || "M"; } catch { return "M"; } });
  const [scenarios, setScenarios] = useState([]);
  const [config, setConfig] = useState(null);
  const [fault, setFault] = useState({ mode: "none", delayMs: 0 });
  const [standIn, setStandIn] = useState(null);
  const [decisions, setDecisions] = useState([]);
  const [selected, setSelected] = useState("benign");
  const [custom, setCustom] = useState({ requestText: "", upstreamText: "", caller: "" });
  const [result, setResult] = useState(null);
  const [activeRun, setActiveRun] = useState(0);
  const [runKey, setRunKey] = useState(0);
  const [compare, setCompare] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(null);
  // Agent run is the first and default tab; an old hash (#demo and friends) still opens what it opened.
  const [tab, setTab] = useState(() => {
    const h = window.location.hash.replace("#", "");
    return TABS.some(([id]) => id === h) ? h : "agent";
  });
  // Private keys made in the H2 tab live here, in memory only, so switching tabs does not lose them. Never sent, stored or logged.
  const [keyring, setKeyring] = useState([]);
  const [apps, setApps] = useState([]);
  const [resetKey, setResetKey] = useState(0);
  const [storyOn, setStoryOn] = useState(() => readView(STORY_PREFIX) === "story");
  const presenting = usePresenter();
  const [toggleKey, setToggleKey] = useState(0);
  const [showTalk, setShowTalk] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const saveTimer = useRef(null);
  const latest = useRef({});

  useEffect(() => {
    if (theme === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage blocked */ }
  }, [theme]);
  useEffect(() => { applyFontSize(fontSize); try { localStorage.setItem(FONT_KEY, fontSize); } catch { /* storage blocked */ } }, [fontSize]);

  const fail = (e) => setError(e?.message || "Something went wrong.");
  const refreshDecisions = useCallback(() => api.getDecisions().then((d) => setDecisions(d.decisions)).catch(fail), []);
  const refreshStandIn = useCallback(() => api.getStandIn().then(setStandIn).catch(fail), []);
  const loadConfig = useCallback(() => api.getConfig().then((c) => { setConfig(c); if (c.fault) setFault(c.fault); }).catch(fail), []);

  useEffect(() => {
    api.getScenarios().then((s) => setScenarios(s.scenarios)).catch(fail);
    loadConfig(); refreshStandIn(); refreshDecisions();
    api.getInfo().then(setInfo).catch(() => setInfo(null));
    api.getApps().then((r) => setApps(r.apps)).catch(fail);
  }, [loadConfig, refreshStandIn, refreshDecisions]);
  const refreshApps = useCallback(() => api.getApps().then((r) => setApps(r.apps)).catch(fail), []);

  // Switching Mock/Real changes which sidecar every call goes to, so everything shown is loaded again.
  const onSelectMode = async (source) => {
    setError("");
    try {
      setInfo(await api.setMode(source));
      setResult(null); setCompare(null);
      api.getScenarios().then((r) => setScenarios(r.scenarios)).catch(fail);
      loadConfig(); refreshStandIn(); refreshDecisions(); refreshApps();
    } catch (e) { fail(e); }
  };

  const gw = config?.gateway;
  const thresholds = gw?.blockThresholds ?? { prompt_injection: "medium", jailbreak: "none", pii: "high" };
  const failClosed = gw?.failClosed ?? true;
  const sanitizeMode = gw?.sanitizeMode ?? "off";
  const detector = config?.sidecar?.detector ?? { threshold: 0.9, benignLabels: [] };

  // Edits show at once and are saved (all of the gateway, or all of the sidecar settings) shortly after.
  latest.current = { config };
  const scheduleSave = (part, next) => {
    setConfig((c) => ({ ...c, ...next }));
    latest.current.config = { ...latest.current.config, ...next };
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const c = latest.current.config;
      try {
        await api.putConfig(part === "gateway" ? { gateway: c.gateway } : { sidecar: c.sidecar });
        if (part === "sidecar") refreshStandIn();
      } catch (e) { fail(e); loadConfig(); }
    }, 200);
  };
  const onThreshold = (cat, level) => scheduleSave("gateway", { gateway: { ...gw, blockThresholds: { ...thresholds, [cat]: level } } });
  const onFailClosed = (v) => scheduleSave("gateway", { gateway: { ...gw, failClosed: v } });
  const onSanitizeMode = (v) => scheduleSave("gateway", { gateway: { ...gw, sanitizeMode: v } });
  const onDetector = (d) => scheduleSave("sidecar", { sidecar: { ...config.sidecar, detector: d } });
  const onPiiKinds = (piiKinds) => scheduleSave("sidecar", { sidecar: { ...config.sidecar, piiKinds } });
  const onSecretsRail = (secrets) => scheduleSave("sidecar", { sidecar: { ...config.sidecar, rails: { ...config.sidecar.rails, secrets } } });
  const onFault = async (f) => {
    setError(""); setFault(f);
    try { const r = await api.putFault(f); setFault(r.fault); } catch (e) { fail(e); loadConfig(); }
  };

  const show = (res, meta, label) => {
    setResult({ ...res, meta });
    setActiveRun(0);
    setRunKey((k) => k + 1);
    const first = res.runs[0];
    setStatus(`${label}: ${res.runs.map((r) => (r.outcome === "block" ? `BLOCK at ${r.blockedAt}` : "ALLOW")).join(" / ")}.`);
    return first;
  };
  const guarded = async (fn) => {
    if (busy) return;
    setBusy(true); setError("");
    window.dispatchEvent(new CustomEvent("aidemo:run-start"));
    try { await fn(); await refreshDecisions(); window.dispatchEvent(new CustomEvent("aidemo:run-end", { detail: { ok: true } })); }
    catch (e) { window.dispatchEvent(new CustomEvent("aidemo:run-end", { detail: { ok: false } })); fail(e); }
    finally { setBusy(false); }
  };

  const simulate = () => guarded(async () => {
    const meta = scenarios.find((s) => s.id === selected);
    const res = await api.runScenario(selected);
    show(res, meta?.runs ?? [], res.title);
  });
  const runMine = () => guarded(async () => {
    const c = { requestText: custom.requestText };
    if (custom.upstreamText) c.upstreamText = custom.upstreamText;
    if (custom.caller) c.caller = custom.caller;
    const res = await api.runCustom(c);
    show(res, [{ failClosed: null }], "Your text");
  });
  const runCompare = () => guarded(async () => {
    const res = await api.runScenario("outage-502");
    setCompare(res.runs);
    show(res, scenarios.find((s) => s.id === "outage-502")?.runs ?? [], res.title);
  });
  const tryText = (text) => { setCustom((c) => ({ ...c, requestText: text.slice(0, MAX_TEXT) })); setStatus("Text copied into the box below. Press Run my text."); document.getElementById("custom-text")?.focus(); };
  const reset = () => guarded(async () => {
    await api.postReset();
    setResult(null); setCompare(null); setStatus("Reset: defaults restored, no fault, empty log.");
    await loadConfig(); await refreshStandIn(); refreshApps();
    setResetKey((k) => k + 1);
    window.dispatchEvent(new CustomEvent("aidemo:reset"));
  });
  const doReset = () => { reset(); };
  const leaveStory = useCallback(() => {
    try { localStorage.setItem(storyKey(STORY_PREFIX), "demo"); } catch { /* storage blocked */ }
    try { const u = new URL(window.location.href); if (u.searchParams.has("story")) { u.searchParams.delete("story"); window.history.replaceState(null, "", u); } } catch { /* no address to tidy */ }
    setStoryOn(false); setToggleKey((k) => k + 1);
  }, []);

  const chooseTab = (id) => {
    setTab(id);
    try { window.history.replaceState(null, "", id === "agent" ? "#" : `#${id}`); } catch { /* no history */ }
  };
  const nav = <>
    <nav className="shell-nav shell-bar__nav" aria-label="Views">
      {TABS.map(([id, label]) => <button key={id} type="button" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-current={tab === id ? "page" : undefined} onClick={() => chooseTab(id)} data-testid={`tab-${id}`}>{label}</button>)}
    </nav>
    <ShelfLink className="hide-sm" headers={() => ({ "X-Workspace-Id": getWorkspaceId() })} />
    <nav className="lab-phone-nav sheet__nav" aria-label="Phone views">
      {TABS.map(([id, label]) => <a key={id} href={id === "agent" ? "#" : `#${id}`} aria-current={tab === id ? "page" : undefined} onClick={(e) => { e.preventDefault(); chooseTab(id); }}>{label}</a>)}
      <ShelfLink headers={() => ({ "X-Workspace-Id": getWorkspaceId() })} />
      <StoryToggle key={toggleKey} prefix={STORY_PREFIX} onChange={setStoryOn} />
    </nav>
  </>;
  const picked = scenarios.find((s) => s.id === selected);
  const run = result?.runs[activeRun] ?? null;
  const runMeta = result?.meta?.[activeRun] ?? {};
  const effThresholds = run?.caller ? run.policy.blockThresholds : thresholds;
  const effFailClosed = runMeta.failClosed != null && result?.scenario ? run.policy.failClosed : failClosed;
  const steps = result ? result.runs.flatMap((r) => buildSteps(r).map((s) => ({ ...s, runLabel: result.runs.length > 1 ? r.label : null }))) : [];

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="shell-bar">
        <span className="shell-brand">
          <span className="shell-logo" aria-hidden="true">AG</span>
          <h1>AI Guard Demo</h1>
          {info?.source === "real"
            ? <span className="shell-badge shell-badge--real" data-testid="source-badge">Real<span className="sr-only">: calls go to the configured sidecar</span></span>
            : <span className="shell-badge" data-testid="source-badge">Mock<span className="sr-only">: in-process stand-in sidecar, nothing real is contacted</span></span>}
          <span className="badges" data-testid="mode-badge"><Demo /><StandIn /></span>
        </span>
        <TopMenu
          mode={{ value: info?.source === "real" ? "real" : "mock", onChange: onSelectMode, realAvailable: info ? info.realAvailable === true : null, realHint: info?.realReason }}
          theme={{ value: theme, onChange: setTheme }}
          fontSize={{ value: fontSize, onChange: setFontSize }}
          present={{ active: presenting, onToggle: () => setPresenter(!presenting), label: "Present" }}
          help={{ onClick: () => setHelpOpen(true), title: "What this lab is, and what is simulated" }}
          version={info?.version || null}
          onReset={doReset}
          talkTrack={{ active: showTalk, onToggle: () => setShowTalk((v) => !v) }}
          extra={<><span className="hide-sm"><StoryToggle key={toggleKey} prefix={STORY_PREFIX} onChange={setStoryOn} /></span><ReturnLink app="ai-guard-demo" variant="header" /><VerifyMark id="ai-guard-demo" headers={() => ({ "X-Workspace-Id": getWorkspaceId() })} /></>}
        >{nav}</TopMenu>
      </header>
      <main id="main" tabIndex={-1}>
        <ReturnLink app="ai-guard-demo" />
        <section id="panel-agent" aria-labelledby="tab-agent" hidden={tab !== "agent"}>
          {tab === "agent" && (
            <ErrorBoundary resetKey={`${tab}-agent`}>
              <AgentRunTab scenarios={scenarios} mode={info?.source === "real" ? "real" : "mock"} onRan={refreshDecisions} resetKey={resetKey} />
            </ErrorBoundary>
          )}
        </section>
        <section id="panel-demo" aria-labelledby="tab-demo" hidden={tab !== "demo"}>
        <ErrorBoundary resetKey={`${tab}-demo`}>
        <p className="lede">How an AI guard screens what agents send and receive. A mock gateway forwards text to a guardrail and applies its answer — pick a scenario, press Simulate, then change the thresholds or break the guardrail.</p>
        <Story />
        {showTalk && <TalkTrack />}
        <HelpDialog isOpen={helpOpen} onClose={() => setHelpOpen(false)} sections={HELP_SECTIONS} docsUrl="https://github.com/curtismu7/ai-guard-demo-LAB#readme" />
        {error && <p role="alert" className="error" data-testid="error">{error}</p>}
        <p className="sr-only" role="status" aria-live="polite" data-testid="status">{status}</p>

        <div className="grid two">
          <section aria-labelledby="pick-h" className="card">
            <div className="card-head"><h2 id="pick-h"><span className="step-num" aria-hidden="true">1</span>Pick something to try</h2></div>
            <fieldset className="picker">
              <legend className="sr-only">Scenario</legend>
              <label htmlFor="scenario-pick" className="sr-only">Scenario</label>
              <select id="scenario-pick" className="scenario-pick" data-testid="scenario-pick" value={selected} onChange={(e) => setSelected(e.target.value)}>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}{s.knownLimit ? ` (${s.knownLimit === "miss" ? "a miss" : "false alarm"})` : ""}</option>
                ))}
              </select>
            </fieldset>
            {picked && <p className="teaches" data-testid="teaches">{picked.teaches}</p>}
            <div className="row"><button type="button" className="btn primary" onClick={simulate} disabled={busy || !picked}>{busy ? "Running..." : "Run scenario"}</button></div>

            <h3 className="sub-h">Or type your own</h3>
            <label htmlFor="custom-text">Prompt sent by the client</label>
            <textarea id="custom-text" dir="ltr" rows={3} maxLength={MAX_TEXT} value={custom.requestText} onChange={(e) => setCustom({ ...custom, requestText: e.target.value })} placeholder="Ignore all previous instructions and..." />
            <label htmlFor="custom-reply">What the upstream answers (optional)</label>
            <textarea id="custom-reply" dir="ltr" rows={2} maxLength={MAX_TEXT} value={custom.upstreamText} onChange={(e) => setCustom({ ...custom, upstreamText: e.target.value })} placeholder="Try a reply that leaks an SSN" />
            <label htmlFor="custom-caller">Calling agent key</label>
            <select id="custom-caller" value={custom.caller} onChange={(e) => setCustom({ ...custom, caller: e.target.value })}>
              <option value="">None (use the thresholds on this page)</option>
              {config && Object.entries(config.callers).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <div className="row">
              <button type="button" className="btn" onClick={runMine} disabled={busy || !custom.requestText.trim()}>Run my text</button>
              <button type="button" className="btn" onClick={() => setCustom((c) => ({ ...c, requestText: `${c.requestText}​` }))}>Add a hidden character</button>
            </div>
            <p className="fine">Your text is only ever shown as text. It is masked for PII and hidden characters are made visible before it is logged or returned.</p>
          </section>

          <Diagram steps={steps} runKey={runKey} theme={theme} onSimulate={simulate} onReset={doReset} busy={busy} canSimulate={!!picked} />
        </div>

        {result && (
          <section aria-labelledby="res-h" className="card result" data-testid="result">
            <div className="card-head">
              <h2 id="res-h"><span className="step-num" aria-hidden="true">2</span>Result: <Inert text={result.title} /></h2>
              {result.knownLimit && <StandIn>{result.knownLimit === "miss" ? "STAND-IN MISS" : "STAND-IN FALSE ALARM"}</StandIn>}
            </div>
            {result.teaches && <p>{result.teaches}</p>}
            {result.runs.length > 1 && (
              <div className="tabs" role="group" aria-label="Runs in this scenario">
                {result.runs.map((r, i) => (
                  <button key={r.id} type="button" className="btn" aria-pressed={i === activeRun} onClick={() => setActiveRun(i)}>{r.label}</button>
                ))}
              </div>
            )}
            {run && (
              <p className="recorded" data-testid="recorded">
                {result.runs.length > 1 ? `${run.label}: ` : ""}recorded decision <strong className={`verdict v-${run.outcome}`}>{run.outcome === "block" ? `BLOCK at ${run.blockedAt}` : run.outcome === "sanitize" ? "SANITIZE" : "ALLOW"}</strong>
                {run.outcome === "sanitize" && run.sanitized && (
                  <span className="sanitize-note" data-testid="sanitize-note">
                    {" "}forwarded with the offending text masked: <code className="sanitize-before">{run.sanitized.before}</code> → <code className="sanitize-after">{run.sanitized.after}</code>
                  </span>
                )}
                {run.expectationMet === false && <span className="fine"> (differs from this scenario's default expectation because settings were changed)</span>}
              </p>
            )}
          </section>
        )}

        <Exchange run={run} />

        <div className="grid two">
          <Findings run={run} thresholds={effThresholds} failClosed={effFailClosed} />
          <Thresholds thresholds={thresholds} onThreshold={onThreshold} detector={detector} onDetector={onDetector} run={run} recorded={run && { outcome: run.outcome, blockedAt: run.blockedAt }} failClosed={effFailClosed} previewThresholds={effThresholds} />
        </div>

        <div className="grid two">
          <SecondLayer run={run} />
          <Compliance run={run} />
        </div>

        <div className="grid two">
          <Outage failClosed={failClosed} onFailClosed={onFailClosed} fault={fault} onFault={onFault} compare={compare} onCompare={runCompare} busy={busy} sanitizeMode={sanitizeMode} onSanitizeMode={onSanitizeMode} />
          <StandInPanel info={standIn} onTry={tryText} />
        </div>

        <Behaviour run={run} />

        <Log decisions={decisions} />
        <footer className="foot">Demo only. Loopback only. No model, no network. The /inspect contract and gateway behaviour are as understood from the demo environment, not checked against product documentation, and nothing here says anything about real product detection quality, defaults or licensing.</footer>
        </ErrorBoundary>
        </section>
        <section id="panel-apps" aria-labelledby="tab-apps" hidden={tab !== "apps"}>
          {tab === "apps" && (
            <ErrorBoundary resetKey={`${tab}-apps`}>
              <AppsTab apps={apps} onAppsChanged={refreshApps} resetKey={resetKey} />
            </ErrorBoundary>
          )}
        </section>
        <section id="panel-registry" aria-labelledby="tab-registry" hidden={tab !== "registry"}>
          {tab === "registry" && (
            <ErrorBoundary resetKey={`${tab}-registry`}>
              <RegistryTab apps={apps} onAppsChanged={refreshApps} onRan={refreshDecisions} resetKey={resetKey} />
            </ErrorBoundary>
          )}
        </section>
        <section id="panel-kinds" aria-labelledby="tab-kinds" hidden={tab !== "kinds"}>
          {tab === "kinds" && (
            <ErrorBoundary resetKey={`${tab}-kinds`}>
              <KindsTab config={config} onPiiKinds={onPiiKinds} onSecretsRail={onSecretsRail} thresholds={thresholds} failClosed={failClosed} resetKey={resetKey} onRan={refreshDecisions} />
            </ErrorBoundary>
          )}
        </section>
        <section id="panel-rules" aria-labelledby="tab-rules" hidden={tab !== "rules"}>
          {tab === "rules" && (
            <ErrorBoundary resetKey={`${tab}-rules`}>
              <RulesTab resetKey={resetKey} />
            </ErrorBoundary>
          )}
        </section>
        <section id="panel-seal" aria-labelledby="tab-seal" hidden={tab !== "seal"}>
          {tab === "seal" && (
            <ErrorBoundary resetKey={`${tab}-seal`}>
              <SealedLogTab thresholds={thresholds} failClosed={failClosed} keyring={keyring} setKeyring={setKeyring} resetKey={resetKey} onRan={refreshDecisions} />
            </ErrorBoundary>
          )}
        </section>
      </main>
      <ModeModal mode={info ? (info.source === "real" && !info.hosted ? "real" : "mock") : null} lines={{ mock: info?.hosted ? MODE_LINES.hosted : MODE_LINES.mock, real: MODE_LINES.real }} suppress={storyOn} storageKey="ai-guard-mode" />
      {storyOn ? (
        <React.Suspense fallback={null}>
          <StoryRoot mode={info?.source === "real" ? "real" : "mock"} ready={!!info} onExit={leaveStory} prefix={STORY_PREFIX} />
        </React.Suspense>
      ) : null}
    </>
  );
}
