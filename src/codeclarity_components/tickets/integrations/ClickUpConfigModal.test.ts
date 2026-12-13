import userEvent from "@testing-library/user-event";
import { render } from "@testing-library/vue";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestApp, org, type TestApp } from "../../../../tests/real-app";

import { takeClickUpOAuthStateMatch } from "./clickup-oauth-handoff";
import ClickUpConfigModal from "./ClickUpConfigModal.vue";

const REDIRECT_URI =
  "https://codeclarity.example/tickets/integrations/clickup/callback";
const AUTHORIZE_URL = "https://app.clickup.com/api?state=state-1";
const redirectPath = `/org/${org.id}/tickets/integrations/clickup/oauth/redirect-uri`;
const urlPath = `/org/${org.id}/tickets/integrations/clickup/oauth/url`;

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

function storedItems(): Record<string, string> {
  const items: Record<string, string> = {};
  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (key !== null) items[key] = sessionStorage.getItem(key) ?? "";
  }
  return items;
}

async function openOAuthTab(): Promise<
  TestApp &
    ReturnType<typeof render> & { user: ReturnType<typeof userEvent.setup> }
> {
  const app = createTestApp({ signedIn: true });
  app.http.on("GET", redirectPath, { data: { redirect_uri: REDIRECT_URI } });
  app.http.on("GET", urlPath, {
    data: { url: AUTHORIZE_URL, state: "state-1", redirect_uri: REDIRECT_URI },
  });
  await app.visit("/tickets");
  const view = render(ClickUpConfigModal, { global: app.global });
  await flushPromises();
  const user = userEvent.setup();
  await user.click(view.getByRole("tab", { name: "OAuth" }));
  return Object.assign(app, view, { user });
}

describe("ClickUpConfigModal OAuth", () => {
  let location: { href: string; origin: string };

  beforeEach(() => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    // A different origin from the API's WEB_HOST, as behind another hostname.
    location = { href: "https://10.0.0.5/tickets", origin: "https://10.0.0.5" };
    vi.stubGlobal("location", location);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the redirect URL the API uses, not the page's origin", async () => {
    const view = await openOAuthTab();

    expect(await view.findByText(REDIRECT_URI)).toBeInTheDocument();
    expect(view.queryByText(/10\.0\.0\.5/)).toBeNull();
  });

  it("starts with no redirect_uri and keeps the state for the callback", async () => {
    const view = await openOAuthTab();

    await view.user.click(
      view.getByRole("button", { name: "Connect to ClickUp" }),
    );
    // It leaves for ClickUp only after hashing the state with Web Crypto.
    await vi.waitFor(() => expect(location.href).toBe(AUTHORIZE_URL));

    const start = view.http.requests.find((r) => r.path === urlPath);
    expect(start?.query.has("redirect_uri")).toBe(false);
    // Only a hash of the state is stored, and it matches once.
    expect(sessionStorage.getItem("clickup_oauth_state_hash")).toMatch(
      /^[0-9a-f]{64}$/,
    );
    expect(Object.values(storedItems())).not.toContain("state-1");
    expect(await takeClickUpOAuthStateMatch("state-1")).toBe(true);
    expect(await takeClickUpOAuthStateMatch("state-1")).toBe(false);
    expect(sessionStorage.getItem("clickup_oauth_org_id")).toBe(org.id);
    expect(location.href).toBe(AUTHORIZE_URL);
  });
});
