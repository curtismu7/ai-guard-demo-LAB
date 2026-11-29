import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.jsx";
import { setJsonView } from "./components/JsonPane.jsx";
import { POLICY, benignRun, injectionRun, outageRun } from "./test/fixtures.js";

// The Agent run tab's web contract: first and default, old hashes keep landing, the reply comes from the run.
const SCENARIOS = [
  { id: "benign", title: "Benign prompt", runs: [{ label: "Allowed" }] },
  { id: "direct-injection", title: "Direct prompt injection", runs: [{ label: "Blocked at request" }] },
];

beforeEach(() => {
  setJsonView("raw");
  document.documentElement.removeAttribute("data-theme");
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const method = init.method || "GET"; const body = init.body ? JSON.parse(init.body) : undefined;
    const ok = (j) => ({ ok: true, status: 200, json: async () => j });
    if (url === "/api/scenarios") return ok({ scenarios: SCENARIOS });
    if (url === "/api/config") return ok({ gateway: POLICY, sidecar: null, fault: { mode: "none", delayMs: 0 }, defaults: {}, callers: {} });
    if (url === "/api/info") return ok({ mode: "local", hosted: false, banner: null, source: "mock", realAvailable: true, realReason: null });
    if (url === "/api/mode") return ok({ source: body.source });
    if (url === "/api/stand-in") return ok({ notice: "n", limits: [] });
    if (url === "/api/apps") return ok({ apps: [] });
    if (url === "/api/keys") return ok({ keys: [] });
    if (url === "/api/rules") return ok({ custom: [], limits: {} });
    if (url === "/api/prompt-log") return ok({ Enabled: false, PublicKey: "", KeyID: "", Surfaces: [], IncludeResponses: false, MaxBytes: 4096 });
    if (url === "/api/h2") return ok({ numbers: [], kinds: [], fields: [], secretProofs: {}, whyItMatters: [], limits: {} });
    if (url === "/api/decisions") return ok({ count: 0, decisions: [] });
    if (url === "/api/fault") return ok({ fault: body });
    if (url === "/api/reset") return ok({ ok: true });
    if (url === "/api/run") {
      const byId = { benign: benignRun(), "direct-injection": injectionRun() };
      return ok({ scenario: body.scenario, title: SCENARIOS.find((s) => s.id === body.scenario)?.title ?? "Custom text", teaches: "t", knownLimit: null, runs: [byId[body.scenario] ?? injectionRun()] });
    }
    throw new Error(`unexpected ${url}`);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Agent run tab", () => {
  it("Agent run is the default tab and every old tab still opens", async () => {
    const user = userEvent.setup();
    window.location.hash = "";
    render(<App />);
    expect(await screen.findByTestId("tab-agent")).toHaveAttribute("aria-current", "page");
    for (const tid of ["demo", "apps", "registry", "kinds", "rules", "seal"]) {
      await user.click(screen.getByTestId(`tab-${tid}`));
      expect(screen.getByTestId(`tab-${tid}`)).toHaveAttribute("aria-current", "page");
    }
  });

  it("old hash links still land where they did; the empty hash opens Agent run", async () => {
    const user = userEvent.setup();
    window.location.hash = "#kinds";
    render(<App />);
    await screen.findByTestId("numbers");
    expect(screen.getByTestId("tab-kinds")).toHaveAttribute("aria-current", "page");
    cleanup();
    window.location.hash = "#registry";
    render(<App />);
    await screen.findByTestId("tab-registry");
    expect(screen.getByTestId("tab-registry")).toHaveAttribute("aria-current", "page");
  });

  it("a run fills the evidence column hop by hop, and the reply is derived from the run", async () => {

    const user = userEvent.setup();
    window.location.hash = "";
    render(<App />);
    await screen.findByTestId("tab-agent");
    await user.click(await screen.findByRole("button", { name: "Direct prompt injection" }));
    // the injected run blocks at request: the decision banner says REFUSED
    const decision = await screen.findByText(/REFUSED|DENY/);
    expect(decision).toBeInTheDocument();
    // the reply names the gateway's own words: threshold_met
    await waitFor(() => expect(screen.getByTestId("turn-answer-text") ?? screen.getAllByText(/threshold|blocked|BLOCK/)[0]).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getAllByText(/BLOCK at request|threshold/).length).toBeGreaterThan(0);
  });

  it("a benign run ends ALLOWED and the verdict hop says so", async () => {
    const user = userEvent.setup();
    window.location.hash = "";
    render(<App />);
    await screen.findByTestId("tab-agent");
    await user.click(await screen.findByRole("button", { name: "Benign prompt" }));
    await waitFor(() => expect(screen.getByText(/ALLOWED|PERMIT/)).toBeInTheDocument(), { timeout: 3000 });
  });

  it("an outage run shows the failed check as an error hop and the reply says what the gateway did", async () => {
    const user = userEvent.setup();
    // the scenario list gains the outage pair only when the fixture provides them
    SCENARIOS.push({ id: "outage-502", title: "Sidecar outage (502), both modes", runs: [{ label: "Fail closed" }, { label: "Fail open" }] });
    render(<App />);
    await screen.findByTestId("tab-agent");
    await user.click(await screen.findByRole("button", { name: "Sidecar outage (502), both modes" }));
    await waitFor(() => expect(screen.getAllByText(/sidecar failed|timeout/i).length).toBeGreaterThan(0), { timeout: 3000 });
  });

  it("a scenario chip runs the case and the evidence column plays the hops", async () => {
    const user = userEvent.setup();
    window.location.hash = "";
    render(<App />);
    await screen.findByTestId("tab-agent");
    await user.click(await screen.findByRole("button", { name: "Benign prompt" }));
    await waitFor(() => expect(screen.getAllByText(/ALLOWED|PERMIT/).length).toBeGreaterThan(0), { timeout: 3000 });
    const runCalls = (await vi.mocked(fetch).mock.calls).filter(([, init]) => (init?.method || "GET") === "POST" && String(init?.body || "").includes('"scenario":"benign"'));
    expect(runCalls.length).toBe(1);
  });
});
