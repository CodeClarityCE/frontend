import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  aiScanEndpoint,
  anthropicEndpoint,
} from "./pages/ai-scan-endpoints.page.mjs";
import { aiScanDetail, AiScansPage } from "./pages/ai-scans.page.mjs";
import { updateProjects } from "./pages/project-fixtures.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

// A moderator reads endpoints without the ADMIN-only fields.
const moderatorView = (e: Record<string, unknown>): Record<string, unknown> => {
  const {
    context_length: _c,
    max_concurrent_scans: _m,
    created_on: _o,
    api_key_last4: _k,
    price_table: _p,
    max_cost_per_scan_usd: _x,
    ...rest
  } = e;
  return rest;
};

async function openStart(
  page: Page,
  options: Parameters<AiScansPage["signInWithScans"]>[0],
): Promise<Locator> {
  const scans = new AiScansPage(page);
  await scans.signInWithScans({ scans: [], role: 1, ...options });
  await scans.goto("proj-2");
  await scans.section.getByRole("button", { name: "New AI scan" }).click();
  return page.getByRole("dialog", { name: "Start an AI scan" });
}

test.describe("Starting AI scans on hosted and local endpoints", () => {
  test("names the provider, model and who consented for a hosted endpoint, and where code goes for a local one", async ({
    page,
  }) => {
    const dialog = await openStart(page, {
      endpoints: [
        moderatorView(anthropicEndpoint()),
        moderatorView(aiScanEndpoint()),
      ],
    });
    const notice = dialog.getByRole("note");
    await expect(notice).toHaveText(
      "Code from this project will be sent to Anthropic (claude-opus-5-5). Consent given by Ada Admin on Nov 2, 2026.",
    );
    await dialog.getByLabel("Model endpoint").selectOption("endpoint-1");
    await expect(notice).toHaveText(
      "Code is sent to http://ollama.lab.example:11434",
    );
  });

  test("a project that keeps hosted endpoints off disables them", async ({
    page,
  }) => {
    const dialog = await openStart(page, {
      endpoints: [anthropicEndpoint(), aiScanEndpoint()],
      projects: updateProjects.map((p) =>
        p["id"] === "proj-2" ? { ...p, allow_hosted_ai_scans: false } : p,
      ),
    });
    const hosted = dialog
      .getByLabel("Model endpoint")
      .getByRole("option", { name: /Hosted Claude/ });
    await expect(hosted).toBeDisabled();
    await expect(hosted).toContainText("not allowed for this project");
    await expect(dialog.getByLabel("Model endpoint")).toHaveValue("endpoint-1");
  });

  test("a hosted endpoint whose consent was withdrawn cannot be chosen", async ({
    page,
  }) => {
    const dialog = await openStart(page, {
      endpoints: [
        anthropicEndpoint({ consent_state: "withdrawn" }),
        aiScanEndpoint(),
      ],
    });
    const hosted = dialog
      .getByLabel("Model endpoint")
      .getByRole("option", { name: /Hosted Claude/ });
    await expect(hosted).toBeDisabled();
    await expect(hosted).toContainText("consent withdrawn");
  });

  test("a hosted scan's Details tab shows who consented and the consent id", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 3,
      scan: aiScanDetail({
        cost_usd: 3.5,
        cost_cap_usd: 25,
        consent: {
          id: "consent-1",
          given_by: "Ada Admin",
          given_on: "2026-11-02T10:00:00.000Z",
        },
      }),
    });
    await scans.gotoScan("?tab=details");
    const details = page.getByRole("tabpanel", { name: "Details" });
    await expect(details).toContainText("Consent by Ada Admin on Nov 2, 2026");
    await expect(details).toContainText("consent-1");
  });
});
