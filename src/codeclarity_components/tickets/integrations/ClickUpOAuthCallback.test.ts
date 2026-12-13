import { render } from "@testing-library/vue";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTestApp, org, type TestApp } from "../../../../tests/real-app";

import {
  keepClickUpOAuthState,
  takeClickUpOAuthToken,
} from "./clickup-oauth-handoff";
import ClickUpConfigModal from "./ClickUpConfigModal.vue";
import ClickUpOAuthCallback from "./ClickUpOAuthCallback.vue";

const ACCESS_TOKEN = "clickup-access-token-123";
const STATE = "state-from-the-api";
const callbackPath = `/org/${org.id}/tickets/integrations/clickup/oauth/callback`;
const workspacesPath = `/org/${org.id}/tickets/integrations/CLICKUP/workspaces`;
const redirectPath = `/org/${org.id}/tickets/integrations/clickup/oauth/redirect-uri`;

// The shared setup stubs sessionStorage as a no-op, so use a real in-memory one.
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => items.delete(key),
    setItem: (key, value) => items.set(key, String(value)),
  };
}

function storedValues(): string[] {
  const values: string[] = [];
  for (const storage of [localStorage, sessionStorage]) {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key !== null) values.push(storage.getItem(key) ?? "");
    }
  }
  return values;
}

// ClickUp sends the browser back to the callback page with a code and the state.
async function openCallback(
  query = `?code=auth-code&state=${STATE}`,
  app: TestApp = createTestApp({ signedIn: true }),
): Promise<TestApp & { findByText: (text: string) => Promise<HTMLElement> }> {
  app.http.on("POST", callbackPath, { data: { access_token: ACCESS_TOKEN } });
  app.http.on("GET", workspacesPath, { data: [] });
  app.http.on("GET", redirectPath, { data: { redirect_uri: "https://x/cb" } });
  await app.visit(`/tickets/integrations/clickup/callback${query}`);
  const { findByText, queryByText } = render(ClickUpOAuthCallback, {
    global: app.global,
  });
  // The state check hashes with Web Crypto, which resolves outside the microtask queue.
  await vi.waitFor(() =>
    expect(queryByText("Connecting to ClickUp")).toBeNull(),
  );
  await flushPromises();
  return Object.assign(app, { findByText });
}

const MISMATCH =
  "This ClickUp reply doesn't match a connection started here. Please connect again.";

describe("ClickUpOAuthCallback", () => {
  beforeEach(async () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    takeClickUpOAuthToken();
    sessionStorage.setItem("clickup_oauth_org_id", org.id);
    await keepClickUpOAuthState(STATE);
  });

  it("keeps the token out of browser storage and still sends it to the API", async () => {
    const app = await openCallback();
    render(ClickUpConfigModal, { global: app.global });
    await flushPromises();

    const exchange = app.http.requests.find((r) => r.path === callbackPath);
    expect(exchange?.body).toEqual({ code: "auth-code", state: STATE });
    const workspaces = app.http.requests.find((r) => r.path === workspacesPath);
    expect(workspaces?.headers.get("x-integration-access-token")).toBe(
      ACCESS_TOKEN,
    );
    expect(storedValues().join(" ")).not.toContain(ACCESS_TOKEN);
  });

  it("hands the token to the setup dialog in memory, once", async () => {
    await openCallback();

    expect(takeClickUpOAuthToken()).toBe(ACCESS_TOKEN);
    expect(takeClickUpOAuthToken()).toBeNull();
  });

  it("goes back to the tickets page to finish the setup", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const app = await openCallback();

      await vi.advanceTimersByTimeAsync(1500);

      expect(app.router.currentRoute.value.path).toBe("/tickets");
      expect(app.router.currentRoute.value.query.clickup_oauth).toBe("success");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["missing", "?code=auth-code"],
    ["wrong", "?code=auth-code&state=attacker-state"],
  ])(
    "refuses a %s state without sending the code to the API",
    async (_, query) => {
      const app = await openCallback(query);

      expect(await app.findByText(MISMATCH)).toBeInTheDocument();
      expect(app.http.requests.some((r) => r.path === callbackPath)).toBe(
        false,
      );
    },
  );

  it("refuses a reply when no connection was started in this tab", async () => {
    sessionStorage.removeItem("clickup_oauth_state_hash");

    const app = await openCallback();

    expect(await app.findByText(MISMATCH)).toBeInTheDocument();
    expect(app.http.requests.some((r) => r.path === callbackPath)).toBe(false);
  });

  it("uses a state once", async () => {
    await openCallback();
    sessionStorage.setItem("clickup_oauth_org_id", org.id);

    const again = await openCallback();

    expect(await again.findByText(MISMATCH)).toBeInTheDocument();
    expect(again.http.requests.some((r) => r.path === callbackPath)).toBe(
      false,
    );
  });

  it("says so when ClickUp's code can't be exchanged", async () => {
    const app = createTestApp({ signedIn: true });
    app.http.on("POST", callbackPath, {}, 500);
    await app.visit(
      `/tickets/integrations/clickup/callback?code=auth-code&state=${STATE}`,
    );
    const { findByText } = render(ClickUpOAuthCallback, {
      global: app.global,
    });

    expect(
      await findByText(
        "ClickUp could not finish the connection. Please connect again.",
      ),
    ).toBeInTheDocument();
  });
});
