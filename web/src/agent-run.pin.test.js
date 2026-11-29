import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Pin test: the vendored agent-run/ files must stay byte-for-byte identical to the canonical
// AI-DEMO-Standalone/shared/agent-run (per agent-run.sha256). A needed change is made in the
// canonical first, then every lab re-vendors. Never edit a vendored file here.
describe("agent-run vendored pin", () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "agent-run");
  const lines = readFileSync(join(dir, "agent-run.sha256"), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  for (const line of lines) {
    const [hash, name] = line.split("  ");
    if (!name || name === "branding/ping-logo.png") continue;
    it(`${name} matches the pin`, () => {
      const actual = createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
      expect(actual).toBe(hash);
    });
  }
  it("the pin file lists files", () => {
    expect(lines.length).toBeGreaterThan(5);
  });
});
