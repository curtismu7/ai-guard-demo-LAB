import { afterEach, expect, test, vi } from "vitest";
import { createHost } from "./storyWiring.js";

afterEach(() => document.body.replaceChildren());

test("the Agent Story prompt presses Direct prompt injection, never the first starter", () => {
  document.body.innerHTML = '<button data-testid="chat-starter">Benign prompt</button><button data-testid="chat-starter">Direct prompt injection</button>';
  const clicks = vi.spyOn(HTMLButtonElement.prototype, "click");
  const host = createHost();
  try {
    host.send({ key: "agent_tab", prompt: { press: "[data-testid=chat-starter]" } });
    expect(clicks).toHaveBeenCalledTimes(1);
    expect(clicks.mock.instances[0].textContent).toBe("Direct prompt injection");
  } finally { clicks.mockRestore(); host.dispose(); }
});
