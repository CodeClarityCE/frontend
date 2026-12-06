import { expect, type Page, test } from "@playwright/test";

import {
  aiScanEndpoint,
  anthropicEndpoint,
  routeEndpoints,
} from "./pages/ai-scan-endpoints.page.mjs";
import {
  ORG,
  organization,
  OrgSettingsPage,
} from "./pages/org-settings.page.mjs";

// Made-up key, built at run time so the secret scan skips it.
const KEY = ["sk", "ant", "e2e", "value"].join("-");

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

async function openCard(
  page: Page,
  options: Parameters<typeof routeEndpoints>[1] = {},
): Promise<Awaited<ReturnType<typeof routeEndpoints>>> {
  const orgs = new OrgSettingsPage(page);
  await orgs.signIn({
    org: organization(ORG, "Test Organization", {
      role: 1,
      ai_scans_enabled: true,
    }),
  });
  const routes = await routeEndpoints(page, options);
  await orgs.gotoOverview();
  return routes;
}

function card(page: Page): ReturnType<Page["getByRole"]> {
  return page.getByRole("region", { name: "AI scans (preview)" });
}

function endpointRow(page: Page, name: string): ReturnType<Page["getByRole"]> {
  return card(page)
    .getByRole("table", { name: "Model endpoints" })
    .getByRole("row")
    .filter({ hasText: name });
}

test.describe("Consent for hosted AI scan endpoints", () => {
  test("adding an Anthropic endpoint shows the consent screen and sends the consent", async ({
    page,
  }) => {
    const routes = await openCard(page, { endpoints: [] });
    await card(page).getByRole("button", { name: "Add endpoint" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a model endpoint" });
    await dialog.getByLabel("Kind").selectOption("anthropic");
    await dialog.getByLabel("Name").fill("Hosted Claude");
    await expect(dialog.getByLabel("Model")).toHaveValue("claude-opus-5-5");
    await dialog.getByLabel("API key").fill(KEY);
    await dialog.getByLabel("Maximum cost per scan (USD)").fill("25");
    await dialog.getByRole("button", { name: "Save" }).click();

    // Nothing is saved until the ADMIN consents.
    const consent = dialog.getByRole("region", {
      name: "Consent to send source code to Anthropic",
    });
    await expect(consent).toContainText("Who receives the code");
    await expect(consent).toContainText("cannot recall code already sent");
    await expect(
      consent.getByRole("link", { name: "Anthropic's terms" }),
    ).toHaveAttribute(
      "href",
      "https://www.anthropic.com/legal/commercial-terms",
    );
    const save = dialog.getByRole("button", { name: "Consent and save" });
    await expect(save).toBeDisabled();
    expect(routes.writes).toEqual([]);

    await consent
      .getByRole("checkbox", {
        name: "I am authorized to send this organization's source code to Anthropic under our agreement with them.",
      })
      .check();
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(routes.writes).toEqual([
      {
        request: `POST /org/${ORG}/ai_scan_endpoints`,
        body: expect.objectContaining({
          kind: "anthropic",
          model: "claude-opus-5-5",
          consent: { authorized: true, text_version: 1 },
        }),
      },
    ]);
  });

  test("an Anthropic endpoint takes an egress proxy base URL, and consent names it", async ({
    page,
  }) => {
    const routes = await openCard(page, { endpoints: [] });
    await card(page).getByRole("button", { name: "Add endpoint" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a model endpoint" });
    await dialog.getByLabel("Kind").selectOption("anthropic");
    await dialog.getByLabel("Name").fill("Proxied Claude");
    await dialog
      .getByLabel("Base URL (optional)")
      .fill("https://egress.corp.example/anthropic");
    await dialog.getByLabel("API key").fill(KEY);
    await dialog.getByLabel("Maximum cost per scan (USD)").fill("25");
    await dialog.getByRole("button", { name: "Save" }).click();

    const consent = dialog.getByRole("region", {
      name: "Consent to send source code to Anthropic",
    });
    await expect(consent).toContainText("Who receives the code");
    expect(routes.consentBaseUrls.at(-1)).toBe(
      "https://egress.corp.example/anthropic",
    );
    await consent.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Consent and save" }).click();
    await expect(dialog).toHaveCount(0);
    expect(routes.writes[0]!.body).toMatchObject({
      kind: "anthropic",
      base_url: "https://egress.corp.example/anthropic",
    });
  });

  test("a cap edit saves without consent; a new model asks for it", async ({
    page,
  }) => {
    const routes = await openCard(page, { endpoints: [anthropicEndpoint()] });
    const edit = (): Promise<void> =>
      endpointRow(page, "Hosted Claude")
        .getByRole("button", { name: "Edit Hosted Claude" })
        .click();
    await edit();
    let dialog = page.getByRole("dialog", { name: "Edit Hosted Claude" });
    await dialog.getByLabel("Maximum cost per scan (USD)").fill("40");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    expect(routes.writes).toHaveLength(1);
    expect(routes.writes[0]!.body).not.toHaveProperty("consent");

    await edit();
    dialog = page.getByRole("dialog", { name: "Edit Hosted Claude" });
    await dialog.getByLabel("Model").fill("claude-sonnet-5-5");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      dialog.getByRole("button", { name: "Consent and save" }),
    ).toBeDisabled();
    expect(routes.writes).toHaveLength(1);
  });

  test("the card says who consented, and local endpoints where code goes", async ({
    page,
  }) => {
    await openCard(page, {
      endpoints: [aiScanEndpoint(), anthropicEndpoint()],
    });
    await expect(endpointRow(page, "Hosted Claude")).toContainText(
      "Consent by Ada Admin on Nov 2, 2026 (text version 1, abababab)",
    );
    await expect(endpointRow(page, "Lab Ollama")).toContainText(
      "Code is sent to http://ollama.lab.example:11434",
    );
  });

  test("withdrawing asks first, says sent code cannot be recalled, and disables the endpoint", async ({
    page,
  }) => {
    const routes = await openCard(page, { endpoints: [anthropicEndpoint()] });
    await endpointRow(page, "Hosted Claude")
      .getByRole("button", { name: "Withdraw consent for Hosted Claude" })
      .click();
    const confirm = page.getByRole("alertdialog", {
      name: "Withdraw consent for Hosted Claude?",
    });
    await expect(confirm).toContainText("Code already sent cannot be recalled");
    await expect(confirm).toContainText("consent withdrawn");
    await confirm.getByRole("button", { name: "Withdraw consent" }).click();

    await expect(endpointRow(page, "Hosted Claude")).toContainText(
      "Consent withdrawn",
    );
    expect(routes.writes).toEqual([
      {
        request: `DELETE /org/${ORG}/ai_scan_endpoints/endpoint-hosted/consent`,
        body: null,
      },
    ]);
  });

  test("consenting again re-enables a withdrawn endpoint", async ({ page }) => {
    const routes = await openCard(page, {
      endpoints: [anthropicEndpoint({ consent_state: "withdrawn" })],
    });
    await endpointRow(page, "Hosted Claude")
      .getByRole("button", { name: "Give consent for Hosted Claude" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Give consent for Hosted Claude",
    });
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Consent" }).click();
    await expect(dialog).toHaveCount(0);
    expect(routes.writes).toEqual([
      {
        request: `POST /org/${ORG}/ai_scan_endpoints/endpoint-hosted/consent`,
        body: { authorized: true, text_version: 1 },
      },
    ]);
    await expect(endpointRow(page, "Hosted Claude")).toContainText(
      "Consent by Ada Admin",
    );
  });

  test("a consent text version bump shows Consent needs renewing", async ({
    page,
  }) => {
    await openCard(page, {
      endpoints: [anthropicEndpoint({ consent_state: "needs_renewal" })],
    });
    const row = endpointRow(page, "Hosted Claude");
    await expect(row).toContainText("Consent needs renewing");
    await expect(
      row.getByRole("button", { name: "Give consent for Hosted Claude" }),
    ).toHaveText("Renew consent");
  });
});
