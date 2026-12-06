import { expect, type Page, test } from "@playwright/test";

import {
  aiScanEndpoint,
  preflightResult,
  routeEndpoints,
} from "./pages/ai-scan-endpoints.page.mjs";
import {
  ORG,
  organization,
  OrgSettingsPage,
} from "./pages/org-settings.page.mjs";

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

test.describe("AI scan endpoints in organization settings", () => {
  test("lists each endpoint with model, label, status and last check", async ({
    page,
  }) => {
    await openCard(page, {
      endpoints: [
        aiScanEndpoint(),
        aiScanEndpoint({
          id: "endpoint-2",
          name: "Small box",
          model: "llama-scan:128k",
          measured: false,
          status: "failing",
          status_error:
            "model llama-scan:128k sets num_ctx 32768, scans need 131072",
        }),
      ],
    });

    const lab = endpointRow(page, "Lab Ollama");
    await expect(lab).toContainText("qwen4-35b-a3b-scan:128k");
    await expect(lab).toContainText("Measured");
    await expect(lab).toContainText("OK");
    await expect(lab).toContainText("Dec 5, 2026");
    const small = endpointRow(page, "Small box");
    await expect(small).toContainText("Unmeasured");
    await expect(small).toContainText("Failing");
    await expect(small).toContainText("sets num_ctx 32768");
  });

  test("says when there is no endpoint yet", async ({ page }) => {
    await openCard(page, { endpoints: [] });
    await expect(card(page)).toContainText("No model endpoint yet");
  });

  test("adds an Ollama endpoint after verifying it", async ({ page }) => {
    const routes = await openCard(page, {
      endpoints: [],
      verify: preflightResult({ version: "0.13.1" }),
    });

    await card(page).getByRole("button", { name: "Add endpoint" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a model endpoint" });
    await expect(dialog.getByLabel("Context length (tokens)")).toHaveValue(
      "131072",
    );
    await expect(dialog.getByLabel("Scans at once")).toHaveValue("1");
    await dialog.getByLabel("Name").fill("Lab Ollama");
    await dialog.getByLabel("Base URL").fill("http://ollama.lab.example:11434");
    await dialog.getByLabel("Model tag").fill("qwen4-35b-a3b-scan:128k");

    await dialog.getByRole("button", { name: "Verify" }).click();
    await expect(dialog.getByRole("status")).toContainText(
      "Ollama 0.13.1 serves 131072 tokens of context",
    );

    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    const fields = {
      name: "Lab Ollama",
      kind: "ollama",
      base_url: "http://ollama.lab.example:11434",
      model: "qwen4-35b-a3b-scan:128k",
      context_length: 131072,
      max_concurrent_scans: 1,
    };
    expect(routes.writes).toEqual([
      { request: `POST /org/${ORG}/ai_scan_endpoints/verify`, body: fields },
      { request: `POST /org/${ORG}/ai_scan_endpoints`, body: fields },
    ]);
    await expect(endpointRow(page, "Lab Ollama")).toContainText("Not checked");
  });

  test("shows why verify failed", async ({ page }) => {
    await openCard(page, {
      endpoints: [],
      verify: preflightResult({
        ok: false,
        error: "Ollama has no model qwen-typo",
        version: null,
        context_length: null,
      }),
    });
    await card(page).getByRole("button", { name: "Add endpoint" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a model endpoint" });
    await dialog.getByLabel("Name").fill("Lab");
    await dialog.getByLabel("Base URL").fill("http://ollama.lab.example:11434");
    await dialog.getByLabel("Model tag").fill("qwen-typo");
    await dialog.getByRole("button", { name: "Verify" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "Ollama has no model qwen-typo",
    );
  });

  test("a private address refused on save is a form error", async ({
    page,
  }) => {
    await openCard(page, {
      endpoints: [],
      refuseSave: {
        status: 400,
        error_code: "AiScanEndpointAddressNotAllowed",
      },
    });
    await card(page).getByRole("button", { name: "Add endpoint" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a model endpoint" });
    await dialog.getByLabel("Name").fill("Local");
    await dialog.getByLabel("Base URL").fill("http://10.0.0.5:11434");
    await dialog.getByLabel("Model tag").fill("qwen4-35b-a3b-scan:128k");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect(dialog.getByRole("alert")).toContainText(
      "private, loopback or link-local address",
    );
    await expect(dialog.getByRole("alert")).toContainText(
      "AI_SCAN_ALLOWED_PRIVATE_HOSTS",
    );
  });

  test("edits an endpoint", async ({ page }) => {
    const routes = await openCard(page);
    await endpointRow(page, "Lab Ollama")
      .getByRole("button", { name: "Edit Lab Ollama" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Edit Lab Ollama" });
    await expect(dialog.getByLabel("Base URL")).toHaveValue(
      "http://ollama.lab.example:11434",
    );
    await dialog.getByLabel("Scans at once").fill("2");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    expect(routes.writes).toEqual([
      {
        request: `PATCH /org/${ORG}/ai_scan_endpoints/endpoint-1`,
        body: {
          name: "Lab Ollama",
          kind: "ollama",
          base_url: "http://ollama.lab.example:11434",
          model: "qwen4-35b-a3b-scan:128k",
          context_length: 131072,
          max_concurrent_scans: 2,
        },
      },
    ]);
  });

  test("Test connection checks a saved endpoint and refreshes its row", async ({
    page,
  }) => {
    const routes = await openCard(page, {
      endpoints: [aiScanEndpoint({ status: "unchecked", checked_at: null })],
      test: preflightResult({
        ok: false,
        error: "Ollama /api/tags is unreachable",
      }),
    });
    const row = endpointRow(page, "Lab Ollama");
    await expect(row).toContainText("Not checked");
    await row.getByRole("button", { name: "Test connection" }).click();

    await expect(row).toContainText("Failing");
    await expect(row).toContainText("Ollama /api/tags is unreachable");
    await expect(row).toContainText("Dec 6, 2026");
    expect(routes.writes).toEqual([
      {
        request: `POST /org/${ORG}/ai_scan_endpoints/endpoint-1/test`,
        body: null,
      },
    ]);
  });

  test("deleting asks first and says active scans stop", async ({ page }) => {
    const routes = await openCard(page);
    await endpointRow(page, "Lab Ollama")
      .getByRole("button", { name: "Delete Lab Ollama" })
      .click();
    const confirm = page.getByRole("alertdialog", {
      name: "Delete Lab Ollama?",
    });
    await expect(confirm).toContainText("endpoint no longer available");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    expect(routes.writes).toEqual([]);

    await endpointRow(page, "Lab Ollama")
      .getByRole("button", { name: "Delete Lab Ollama" })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(card(page)).toContainText("No model endpoint yet");
    expect(routes.writes).toEqual([
      {
        request: `DELETE /org/${ORG}/ai_scan_endpoints/endpoint-1`,
        body: null,
      },
    ]);
  });
});
