import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectMainSnapshot } from "./helpers/aria-snapshot.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { aiScanEndpoint } from "./pages/ai-scan-endpoints.page.mjs";
import {
  aiScan,
  aiScanDetail,
  AiScansPage,
  findingDetail,
  findingRow,
  hypothesis,
} from "./pages/ai-scans.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

// The review shown as chosen for a listed finding.
async function expectChosen(
  scans: AiScansPage,
  key: string,
  label: string,
): Promise<void> {
  await expect(scans.findingReview(key).locator("[data-state=on]")).toHaveText(
    label,
  );
}

test.describe("AI scans on the project page", () => {
  test("lists the project's scans with status and finding counts", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [
        aiScan(),
        aiScan({
          id: "scan-0",
          status: "running",
          stage: "triage",
          finding_count: 0,
          new_finding_count: 0,
          ended_on: null,
          created_on: "2026-11-20T09:00:00.000Z",
        }),
      ],
    });
    await scans.goto("proj-2");

    await expect(scans.section).toBeVisible();
    await expect(scans.section.getByTitle(/Preview feature/)).toBeVisible();
    const rows = scans.section.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Finished");
    await expect(rows.first()).toContainText("2 findings");
    await expect(rows.first()).toContainText("1 new");
    await expect(rows.nth(1)).toContainText("Running");
    await expect(rows.nth(1)).toContainText("Triage: picking the hypotheses");
    await expect(
      rows.first().getByRole("link", { name: /AI scan of Dec 1, 2026/ }),
    ).toHaveAttribute("href", "/project/proj-2/ai-scans/scan-1");
    await expect(
      rows.first().getByRole("link", { name: "Analysis" }),
    ).toHaveAttribute("href", /analysis_id=analysis-7/);

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "project-ai-scans");
  });

  test("a member sees nothing while AI scans are off", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [], aiScansEnabled: false, role: 2 });
    await scans.goto("proj-2");

    await expect(scans.heading).toHaveText("web-frontend");
    await expect(scans.updates.row("lodash")).toBeVisible();
    await expect(scans.section).toHaveCount(0);
    await expect(page.getByText(/AI scans/)).toHaveCount(0);
  });

  test("an admin is pointed to organization settings while AI scans are off", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [], aiScansEnabled: false, role: 1 });
    await scans.goto("proj-2");

    await expect(scans.updates.row("lodash")).toBeVisible();
    await expect(scans.section).toHaveCount(0);
    await expect(
      page.getByText(
        "AI scans are available in preview. Turn on in organization settings",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "organization settings" }),
    ).toHaveAttribute("href", /\/orgs\/manage\/main\/org-123\/?$/);
    expect(scans.created).toEqual([]);
  });

  test("scans stay listed after AI scans are switched off, with no New AI scan", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ aiScansEnabled: false, role: 2 });
    await scans.goto("proj-2");

    await expect(scans.section.getByRole("listitem")).toHaveCount(1);
    await expect(
      scans.section.getByRole("button", { name: "New AI scan" }),
    ).toHaveCount(0);
    await expect(page.getByText(/available in preview/)).toHaveCount(0);
  });

  test("an admin still sees the pointer to organization settings above past scans", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ aiScansEnabled: false, role: 1 });
    await scans.goto("proj-2");

    await expect(scans.section.getByRole("listitem")).toHaveCount(1);
    await expect(
      page.getByText(
        "AI scans are available in preview. Turn on in organization settings",
      ),
    ).toBeVisible();
  });

  test("a USER reads scans but cannot start one", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ role: 3 });
    await scans.goto("proj-2");

    await expect(scans.section.getByRole("listitem")).toHaveCount(1);
    await expect(
      scans.section.getByRole("button", { name: "New AI scan" }),
    ).toHaveCount(0);
  });

  test("New AI scan queues a companion scan on the chosen endpoint and opens it", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      endpoints: [
        aiScanEndpoint(),
        aiScanEndpoint({
          id: "endpoint-2",
          name: "Other box",
          model: "llama-scan:128k",
          measured: false,
        }),
      ],
    });
    await scans.goto("proj-2");

    await expect(scans.section).toContainText("No AI scans yet");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    const endpoint = dialog.getByLabel("Model endpoint");
    await expect(endpoint.getByRole("option")).toHaveText([
      "Lab Ollama (qwen4-35b-a3b-scan:128k), measured",
      "Other box (llama-scan:128k), unmeasured",
    ]);
    await endpoint.selectOption("endpoint-2");
    await dialog.getByRole("button", { name: "Start" }).click();

    await expect(page).toHaveURL(/\/project\/proj-2\/ai-scans\/scan-new$/);
    expect(scans.created).toEqual([
      { mode: "companion", endpoint_id: "endpoint-2" },
    ]);
  });

  test("New AI scan can start an unattended scan", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [] });
    await scans.goto("proj-2");

    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    await expect(
      dialog.getByRole("radio", { name: "Companion" }),
    ).toBeChecked();
    await dialog.getByRole("radio", { name: "Unattended" }).click();
    await expectNoAxeViolations(page);
    await dialog.getByRole("button", { name: "Start" }).click();

    await expect(page).toHaveURL(/\/project\/proj-2\/ai-scans\/scan-new$/);
    expect(scans.created).toEqual([
      { mode: "unattended", endpoint_id: "endpoint-1" },
    ]);
  });

  test("a failing endpoint cannot be chosen and shows its error", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      endpoints: [
        aiScanEndpoint({
          status: "failing",
          status_error: "Ollama /api/tags is unreachable",
        }),
        aiScanEndpoint({ id: "endpoint-2", name: "Other box" }),
      ],
    });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    const failing = dialog
      .getByLabel("Model endpoint")
      .getByRole("option", { name: /Lab Ollama/ });
    await expect(failing).toBeDisabled();
    await expect(failing).toContainText("Ollama /api/tags is unreachable");
    await expect(dialog.getByLabel("Model endpoint")).toHaveValue("endpoint-2");
  });

  test("a refused start says the endpoint is unavailable", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      startError: {
        status_code: 409,
        status: "failure",
        error_code: "AiScanEndpointUnavailable",
        error_message: "AiScanEndpointUnavailable",
      },
    });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    await page
      .getByRole("dialog", { name: "Start an AI scan" })
      .getByRole("button", { name: "Start" })
      .click();
    await expect(
      page.getByText(
        "This endpoint was removed or fails its check. Choose another one",
      ),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/project\/proj-2$/);
  });

  test("with no endpoint an admin is pointed to organization settings", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [], endpoints: [], role: 1 });
    await scans.goto("proj-2");

    await expect(scans.updates.row("lodash")).toBeVisible();
    await expect(scans.section).toHaveCount(0);
    await expect(
      page.getByText("Add a model endpoint in organization settings"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "organization settings" }),
    ).toHaveAttribute("href", /\/orgs\/manage\/main\/org-123\/?$/);
  });

  test("with no endpoint and AI scans off an admin is asked for an endpoint first", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      endpoints: [],
      aiScansEnabled: false,
      role: 1,
    });
    await scans.goto("proj-2");

    await expect(
      page.getByText("Add a model endpoint in organization settings"),
    ).toBeVisible();
    await expect(page.getByText(/available in preview/)).toHaveCount(0);
  });

  test("with no endpoint a moderator sees nothing", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [], endpoints: [], role: 2 });
    await scans.goto("proj-2");

    await expect(scans.updates.row("lodash")).toBeVisible();
    await expect(scans.section).toHaveCount(0);
    await expect(page.getByText(/AI scans|model endpoint/)).toHaveCount(0);
  });
});

test.describe("AI scan page", () => {
  test("shows the preview banner and the Findings, Live and Details tabs", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoScan();

    await expect(scans.heading).toContainText("AI scan of Dec 1, 2026");
    await expect(
      page
        .getByRole("main")
        .getByTitle(/Preview feature/)
        .first(),
    ).toBeVisible();
    const banner = page.getByRole("note", { name: "About AI scan findings" });
    await expect(banner).toHaveText(
      /AI scan findings are suggestions from a language model and need your review\. In our only test, it found 1 of 6 known vulnerabilities in one project\./,
    );
    await expect(banner.getByRole("link")).toHaveAttribute(
      "href",
      /^https:\/\//,
    );
    await expect(
      banner.getByRole("button", { name: /dismiss|close/i }),
    ).toHaveCount(0);

    const tabs = page.getByRole("tablist", { name: "AI scan" });
    await expect(tabs.getByRole("tab")).toHaveText([
      "Findings",
      "Live",
      "Details",
    ]);
    await expect(tabs.getByRole("tab", { name: "Findings" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
  });

  test("the Details tab shows the configuration, commits and timings", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoScan("?tab=details");

    const details = page.getByRole("tabpanel", { name: "Details" });
    await expect(details).toContainText("Companion");
    await expect(details).toContainText("Finished");
    await expect(details).toContainText("4f2c1a9");
    await expect(details).toContainText("9a8b7c6");
    await expect(details).toContainText(
      "The latest analysis is at a newer commit; findings are not re-checked.",
    );
    await expect(
      details.getByRole("link", { name: "View the analysis" }),
    ).toHaveAttribute("href", /analysis_id=analysis-7/);
    await expect(details).toContainText("Dec 1, 2026");

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "ai-scan-details");
  });

  test("shows a failed scan's reason", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: aiScanDetail({
        status: "failed",
        failure_reason: "run an analysis first",
        finding_count: 0,
      }),
    });
    await scans.gotoScan("?tab=details");

    await expect(page.getByRole("tabpanel", { name: "Details" })).toContainText(
      "run an analysis first",
    );
  });

  test("downloads the findings as SARIF", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoScan();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export SARIF" }).click();
    const file = await download;

    expect(file.suggestedFilename()).toBe("web-frontend-ai-scan-scan-1.sarif");
    expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual({
      version: "2.1.0",
      runs: [],
    });
  });
});

test.describe("AI scan records", () => {
  test("an admin downloads the record, labelled as holding the source", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ role: 1 });
    await scans.gotoScan("?tab=details");

    const details = page.getByRole("tabpanel", { name: "Details" });
    await expect(details).toContainText(
      "Contains your source code as sent to the model.",
    );
    const download = page.waitForEvent("download");
    await details.getByRole("button", { name: "Download record" }).click();
    const file = await download;

    expect(file.suggestedFilename()).toBe(
      "web-frontend-ai-scan-scan-1-record.tar.zst",
    );
    expect(await readFile(await file.path(), "utf8")).toBe("zstd archive");
  });

  test("a moderator sees no download", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ role: 2 });
    await scans.gotoScan("?tab=details");

    const details = page.getByRole("tabpanel", { name: "Details" });
    await expect(details).toContainText("Companion");
    await expect(
      details.getByRole("button", { name: "Download record" }),
    ).toHaveCount(0);
  });

  test("says when the record was deleted, to every member", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 3,
      scan: aiScanDetail({ record_deleted_at: "2027-03-01T12:00:00.000Z" }),
    });
    await scans.gotoScan("?tab=details");

    const details = page.getByRole("tabpanel", { name: "Details" });
    await expect(details).toContainText(
      "Record deleted on Mar 1, 2027; findings and decisions are kept",
    );
    await expect(
      details.getByRole("button", { name: "Download record" }),
    ).toHaveCount(0);
  });

  test("shows the API's refusal of a download", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      recordError: {
        status_code: 503,
        status: "failure",
        error_code: "AiScanRecordsUnavailable",
        error_message:
          "Scan records cannot be downloaded right now: the AI scan service is not reachable.",
      },
    });
    await scans.gotoScan("?tab=details");

    await page.getByRole("button", { name: "Download record" }).click();
    await expect(
      page.getByText(
        "Scan records cannot be downloaded right now: the AI scan service is not reachable.",
      ),
    ).toBeVisible();
  });
});

test.describe("AI scan findings", () => {
  const refuted = findingRow({
    id: "finding-6",
    key: "F6",
    also: [],
    summary: "Export route skips the role check",
    severity: "critical",
    verdict: "refuted",
    verifier_summary: "Refuted: a guard on the controller checks the role.",
    is_new: false,
  });
  const unverified = findingRow({
    id: "finding-8",
    key: "F8",
    also: [],
    summary: "Webhook secret is compared byte by byte",
    verdict: null,
    unverified: true,
    verifier_summary: null,
    is_new: false,
  });

  test("shows the result, the verifier's reason and the review of each finding", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      hypothesisReads: [
        [
          hypothesis("H1", { status: "stopped", stop: "nothing-new" }),
          hypothesis("H2", { status: "not-picked" }),
          hypothesis("H3", { status: "rejected" }),
        ],
      ],
    });
    await scans.gotoScan();

    await expect(
      page.getByRole("heading", {
        name: "2 findings: 2 confirmed by the verifier",
      }),
    ).toBeVisible();
    await expect(scans.findings).toContainText(
      "1 of 3 suspected flaws were investigated (1 not picked, 1 rejected).",
    );
    await expect(scans.findings).toContainText("1 still to review.");

    const f3 = scans.findingRow("F3");
    await expect(f3).toContainText("High");
    await expect(f3).toContainText(
      "Verifier: the query string reaches the SQL text without escaping.",
    );
    await expect(f3).toContainText("SQL Injection (CWE-89)");
    await expect(f3).toContainText("confidence high");
    await expect(f3).toContainText("reported 3 times");
    await expect(f3.getByText("New", { exact: true })).toBeVisible();
    await expect(
      f3.getByRole("link", { name: "src/routes/orders.ts:42" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/example/web-frontend/blob/4f2c1a9e7b3d5c8a0e1f2b3c4d5e6f7a8b9c0d1e/src/routes/orders.ts#L42",
    );
    await expect(
      f3.getByRole("link", { name: /Order search/ }),
    ).toHaveAttribute("href", "/project/proj-2/ai-scans/scan-1/findings/F3");
    await expectChosen(scans, "F3", "Decide later");

    const f5 = scans.findingRow("F5");
    await expectChosen(scans, "F5", "Confirmed");
    await expect(f5).toContainText("Reviewed in the scan of Nov 20, 2026");
    await expect(f5).toContainText("One quote does not match its cited lines");
    await expect(f5.getByText("New", { exact: true })).toHaveCount(0);

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "ai-scan-findings");
  });

  test("groups by verdict and hides nothing", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [
        unverified,
        refuted,
        findingRow({ id: "finding-9", key: "F9", severity: "low" }),
        findingRow({ review_state: "false_positive" }),
      ],
    });
    await scans.gotoScan();

    await expect(
      page.getByRole("heading", {
        name: "4 findings: 2 confirmed by the verifier, 1 refuted, 1 not verified",
      }),
    ).toBeVisible();
    await expect(scans.findings.getByRole("heading", { level: 3 })).toHaveText([
      "Confirmed by the verifier (2)",
      "Refuted by the verifier (1)",
      "Not verified (1)",
    ]);
    const confirmed = page.getByRole("list", {
      name: "Confirmed by the verifier",
    });
    await expect(confirmed.getByRole("listitem")).toHaveText([/F3/, /F9/]);
    await expectChosen(scans, "F3", "False positive");
  });

  test("the filter shows what is left to review or new, and a reload keeps it", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [
        findingRow(),
        refuted,
        findingRow({
          id: "finding-5",
          key: "F5",
          review_state: "confirmed",
        }),
      ],
    });
    await scans.gotoScan();
    const filter = page.getByRole("group", { name: "Findings to show" });
    const rows = scans.findings.getByRole("listitem");
    await expect(rows).toHaveCount(3);

    await filter.getByText("New (2)").click();
    await expect(page).toHaveURL(/show=new/);
    await expect(rows).toHaveText([/F3/, /F5/]);

    await filter.getByText("To review (2)").click();
    await expect(page).toHaveURL(/show=to_review/);
    await expect(rows).toHaveText([/F3/, /F6/]);
    await page.reload();
    await expect(rows).toHaveText([/F3/, /F6/]);

    // A reviewed row stays where it is until the filter changes.
    await scans.findingReview("F3").getByText("Confirmed").click();
    await expect(filter).toContainText("To review (1)");
    await expect(rows).toHaveCount(2);

    await filter.getByText("All (3)").click();
    await expect(page).not.toHaveURL(/show=/);
    await expect(rows).toHaveCount(3);
  });

  test("Confirmed saves at once and Decide later takes it back", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoScan();

    await scans.findingReview("F3").getByText("Confirmed").click();
    await expect(page.getByText("F3 saved as Confirmed")).toBeVisible();
    await expectChosen(scans, "F3", "Confirmed");
    await expect(scans.findings).toContainText("All reviewed.");

    // The choice already saved sends nothing.
    await scans.findingReview("F3").getByText("Confirmed").click();
    await scans.findingReview("F3").getByText("Decide later").click();
    await expect(page.getByText("F3 saved as Unreviewed")).toBeVisible();
    await expect(scans.findings).toContainText("1 still to review.");
    expect(scans.reviews).toEqual([
      { state: "confirmed" },
      { state: "unreviewed" },
    ]);
  });

  test("False positive asks for a statement, starting from the verifier's reason", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ findings: [findingRow(), refuted] });
    await scans.gotoScan();

    await scans.findingReview("F6").getByText("False positive").click();
    const statement = page.getByLabel("Why is F6 a false positive?");
    await expect(statement).toHaveValue(
      "Refuted by the verifier: a guard on the controller checks the role.",
    );
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expectChosen(scans, "F6", "Decide later");
    expect(scans.reviews).toEqual([]);

    await scans.findingReview("F6").getByText("False positive").click();
    await page.getByRole("button", { name: "Save as false positive" }).click();
    await expect(page.getByText("F6 saved as False positive")).toBeVisible();

    // Nothing is suggested against a finding the verifier confirmed.
    await scans.findingReview("F3").getByText("False positive").click();
    await expect(page.getByLabel("Why is F3 a false positive?")).toHaveValue(
      "",
    );
    await page.getByRole("button", { name: "Save as false positive" }).click();
    await expect(scans.findingRow("F3")).toContainText(
      "Say why this is a false positive.",
    );
    expect(scans.reviews).toEqual([
      {
        state: "false_positive",
        note: "Refuted by the verifier: a guard on the controller checks the role.",
      },
    ]);
  });

  test("a refused review is explained and changes nothing", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      reviewError: {
        status_code: 403,
        status: "failure",
        error_code: "NotAuthorized",
        error_message: "You are not allowed to do this.",
      },
    });
    await scans.gotoScan();

    await scans.findingReview("F3").getByText("Confirmed").click();
    await expect(scans.findingRow("F3")).toContainText(
      "You are not allowed to do this.",
    );
    await expectChosen(scans, "F3", "Decide later");
  });

  test("an accepted risk shows its end and is changed on the finding's page", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [
        findingRow({
          review_state: "accepted_risk",
          review_expires_on: "2099-01-31T00:00:00.000Z",
        }),
      ],
    });
    await scans.gotoScan();

    await expect(scans.findingRow("F3")).toContainText(
      "Accepted risk until Jan 31, 2099",
    );
    await expect(scans.findingReview("F3")).toHaveCount(0);
  });

  test("says when the scan reported nothing", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [],
      hypothesisReads: [
        [
          hypothesis("H1", { status: "stopped", stop: "nothing-new" }),
          hypothesis("H2", { status: "not-picked" }),
        ],
      ],
    });
    await scans.gotoScan();

    await expect(scans.findings).toContainText(
      "This scan reported no findings. 1 of 2 suspected flaws were investigated (1 not picked).",
    );
  });
});

test.describe("AI scan finding page", () => {
  test("shows the explanation, source to sink, citations and how it was found", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    const main = page.getByRole("main");
    await expect(scans.heading).toContainText(
      "F3 Order search builds SQL from the query string",
    );
    await expect(main.getByTitle(/Preview feature/).first()).toBeVisible();
    await expect(main).toContainText("Also reported as F7, F9");
    await expect(main).toContainText("Looks similar to F11");
    await expect(main).toContainText(
      "The q parameter reaches a raw query, so a crafted value changes the SQL.",
    );

    const steps = page.getByRole("list", { name: "Source to sink" });
    await expect(steps.getByRole("listitem")).toHaveText([
      /src\/routes\/orders\.ts:30.*req\.query\.q is read/,
      /src\/db\/orders\.ts:12.*joined into the SQL text/,
    ]);
    await expect(
      steps.getByRole("link", { name: "src/db/orders.ts:12" }),
    ).toHaveAttribute("href", /\/blob\/4f2c1a9.*\/src\/db\/orders\.ts#L12$/);

    // The code at fault is open near the top; the other quotes open on request.
    const code = page.getByRole("region", { name: "Affected code" });
    await expect(
      code.getByText("export function search(q: string) {"),
    ).toBeVisible();
    await expect(
      code.getByRole("link", {
        name: "Open in the repository: src/db/orders.ts:11-12",
      }),
    ).toHaveAttribute("href", /\/blob\/4f2c1a9.*\/src\/db\/orders\.ts#L11$/);
    const citations = page.getByRole("region", { name: "Citations" });
    const quote = citations.getByText("const q = String(req.query.q);");
    await expect(quote).toBeHidden();
    await citations.getByText("src/routes/orders.ts:30-30").click();
    await expect(quote).toBeVisible();

    const advice = page.getByRole("region", { name: "What to do" });
    await expect(advice.getByRole("heading", { level: 3 })).toHaveText([
      "Who can attack",
      "Impact",
      "Suggested fix",
      "Test to add",
    ]);
    await expect(advice).toContainText("Pass q to db.query() as a parameter");
    await expect(advice).toContainText("check the fix before you use it");

    const verifier = page.getByRole("region", {
      name: "Confirmed by the verifier",
    });
    await expect(verifier).toContainText(
      "The query string reaches the SQL text without escaping.",
    );
    await expect(verifier).not.toContainText("Tracing search()");
    await verifier
      .getByRole("button", { name: "Show the full reason" })
      .click();
    await expect(verifier).toContainText("Tracing search()");

    const found = page.getByRole("region", { name: "How it was found" });
    await expect(found).toContainText("S2 Orders API");
    await expect(found).toContainText("H4 Search input reaches SQL");
    await expect(found).toContainText("injection");
    await expect(found).toContainText("Pass 1");
    await expect(found).toContainText("V3");

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "ai-scan-finding");
  });

  test("a finding without advice or a matched quote leaves both out", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({ advice: null, citations: [] }),
    });
    await scans.gotoFinding();

    await expect(
      page.getByRole("region", { name: "How it was found" }),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "What to do" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("region", { name: "Affected code" }),
    ).toHaveCount(0);
  });

  test("links to similar findings and to the next one to review", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [
        findingRow(),
        findingRow({
          id: "finding-10",
          key: "F10",
          also: ["F11"],
          summary: "Order export builds SQL too",
        }),
      ],
    });
    await scans.gotoFinding();

    const url = "/project/proj-2/ai-scans/scan-1/findings/F10";
    // F11 was merged into F10, so the link names F10.
    await expect(
      page.getByRole("link", { name: "F10", exact: true }),
    ).toHaveAttribute("href", url);
    const next = page
      .getByRole("region", { name: "Review", exact: true })
      .getByRole("link", { name: "F10 Order export builds SQL too" });
    await expect(next).toHaveAttribute("href", url);
  });

  test("the review stays in view while the evidence scrolls", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({
        explanation: "The id is never checked.\n\n".repeat(80),
      }),
    });
    await scans.gotoFinding();

    await page
      .getByRole("region", { name: "How it was found" })
      .scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("button", { name: "Save review" }),
    ).toBeInViewport();
  });

  test("a merged member's key shows its root finding", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding("F7");

    await expect(scans.heading).toContainText("F3");
    await expect(page).toHaveURL(/\/findings\/F3$/);
  });

  test("flags a citation the check could not find", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({
        citation_flags: ["Citation 1: quoted lines not found"],
        citations: [
          {
            file: "src/db/orders.ts",
            start_line: 11,
            end_line: 11,
            lines: ["export function search(q: string) {"],
            flag: "quoted lines not found",
          },
        ],
      }),
    });
    await scans.gotoFinding();

    await expect(page.getByRole("region", { name: "Citations" })).toContainText(
      "This quote does not match the cited lines",
    );
    await expect(
      page.getByRole("region", { name: "Confirmed by the verifier" }),
    ).toContainText("One quote does not match its cited lines");
  });

  test("Copy as issue puts Markdown with a link to the finding on the clipboard", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    await page.getByRole("button", { name: "Copy as issue" }).click();
    await expect(
      page.getByText("Copied the finding as an issue"),
    ).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain(
      "## AI scan finding F3: Order search builds SQL from the query string",
    );
    expect(text).toMatch(
      /1\. \[`src\/routes\/orders\.ts:30`\]\(https:.*#L30\) req\.query\.q is read/,
    );
    expect(text).toContain("### Suggested fix");
    expect(text).toContain("export function search(q: string) {");
    expect(text).toContain(
      "The query string reaches the SQL text without escaping.",
    );
    expect(text).toContain("/project/proj-2/ai-scans/scan-1/findings/F3");
  });
});

test.describe("Tracking an AI scan finding", () => {
  test("Create ticket makes a ticket with the issue text and then links to it", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    await page.getByRole("button", { name: "Create ticket" }).click();

    await expect(page.getByText("Ticket created")).toBeVisible();
    expect(scans.tickets).toHaveLength(1);
    expect(scans.tickets[0]).toContain(
      "## AI scan finding F3: Order search builds SQL from the query string",
    );
    expect(scans.tickets[0]).toContain("### Suggested fix");
    const main = page.getByRole("main");
    await expect(main).toContainText(
      /Tracked by the ticket\s*Order search builds SQL from the query string/,
    );
    await expect(
      main.getByRole("link", {
        name: "Order search builds SQL from the query string",
      }),
    ).toHaveAttribute("href", "/tickets/ticket-9");
    await expect(
      page.getByRole("button", { name: "Create ticket" }),
    ).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("a finding a ticket tracks, from this scan or an earlier one, shows it", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({
        ticket: {
          id: "ticket-4",
          title: "Fix order search",
          status: "RESOLVED",
        },
      }),
    });
    await scans.gotoFinding();

    const main = page.getByRole("main");
    await expect(main).toContainText(
      /Tracked by the ticket\s*Fix order search/,
    );
    await expect(main).toContainText("Resolved");
    await expect(
      page.getByRole("button", { name: "Create ticket" }),
    ).toHaveCount(0);
  });

  test("marks a finding fixed with an optional note", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await review.getByLabel("Review state").selectOption("fixed");
    await expect(review.getByLabel("Note (optional)")).toBeVisible();
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(page.getByText("Review saved")).toBeVisible();

    await review.getByLabel("Note (optional)").fill("Fixed in 4f2a91c");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect.poll(() => scans.reviews.length).toBe(2);
    expect(scans.reviews).toEqual([
      { state: "fixed" },
      { state: "fixed", note: "Fixed in 4f2a91c" },
    ]);
    await expectNoAxeViolations(page);
  });

  test("says when a later scan found again what was marked fixed", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [
        findingRow({
          found_again: true,
          carried_from_scan_on: "2026-11-20T09:00:00.000Z",
        }),
      ],
      finding: findingDetail({
        found_again: true,
        carried_from_scan_on: "2026-11-20T09:00:00.000Z",
        reviews: [
          {
            id: "r-3",
            state: "unreviewed",
            note: "Fixed in 4f2a91c",
            expires_on: null,
            author: { id: "user-1", name: "John Doe" },
            source: "found_again",
            carried_from_scan_on: "2026-11-20T09:00:00.000Z",
            created_on: "2026-12-01T13:31:00.000Z",
          },
        ],
      }),
    });
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await expect(review).toContainText(
      /Marked fixed in the scan of .*, and found again by this scan/,
    );
    await expect(
      review.getByRole("list", { name: "Review history" }),
    ).toContainText(
      /Found again by this scan after being marked fixed in the scan of .*Fixed in 4f2a91c/,
    );

    await scans.gotoScan();
    await expect(page.getByRole("main")).toContainText(
      /Found again: marked fixed in the scan of/,
    );
  });

  test("a fixed finding says so in the list instead of offering choices", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      findings: [findingRow({ review_state: "fixed" })],
    });
    await scans.gotoScan();

    await expect(page.getByRole("group", { name: "Review of F3" })).toHaveCount(
      0,
    );
    await expect(page.getByRole("main")).toContainText("Fixed");
  });
});

test.describe("Reviewing an AI scan finding", () => {
  test("confirms a finding", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await review.getByLabel("Review state").selectOption("confirmed");
    await review.getByRole("button", { name: "Save review" }).click();

    await expect(page.getByText("Review saved")).toBeVisible();
    expect(scans.reviews).toEqual([{ state: "confirmed" }]);
  });

  test("a false positive needs a statement", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await review.getByLabel("Review state").selectOption("false_positive");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(review).toContainText("Say why this is a false positive.");
    expect(scans.reviews).toEqual([]);

    await review.getByLabel("Statement").fill("q is a validated enum");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(page.getByText("Review saved")).toBeVisible();
    expect(scans.reviews).toEqual([
      { state: "false_positive", note: "q is a validated enum" },
    ]);

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
  });

  test("an accepted risk needs a statement and an expiry", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await review.getByLabel("Review state").selectOption("accepted_risk");
    await review.getByLabel("Statement").fill("Internal tool only");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(review).toContainText("Pick when the accepted risk ends.");
    expect(scans.reviews).toEqual([]);

    await review.getByLabel("Expires on").fill("2099-01-31");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(page.getByText("Review saved")).toBeVisible();
    expect(scans.reviews).toEqual([
      {
        state: "accepted_risk",
        note: "Internal tool only",
        expires_on: "2099-01-31",
      },
    ]);
  });

  test("only admins may accept a risk", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ role: 3 });
    await scans.gotoFinding();

    const select = page
      .getByRole("region", { name: "Review" })
      .getByLabel("Review state");
    await expect(select.locator("option[value=accepted_risk]")).toBeDisabled();
    await expect(page.getByRole("region", { name: "Review" })).toContainText(
      "Accepted risk needs an organisation admin.",
    );
  });

  test("shows the API's refusal", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      reviewError: {
        status_code: 403,
        status: "failure",
        error_code: "NotAuthorized",
        error_message: "You are not allowed to do this.",
      },
    });
    await scans.gotoFinding();

    const review = page.getByRole("region", { name: "Review" });
    await review.getByLabel("Review state").selectOption("confirmed");
    await review.getByRole("button", { name: "Save review" }).click();
    await expect(review).toContainText("You are not allowed to do this.");
  });

  test("lists the review history, carried-over reviews included", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({
        review_state: "false_positive",
        carried_from_scan_on: "2026-11-20T09:00:00.000Z",
        reviews: [
          {
            id: "r-2",
            state: "false_positive",
            note: "q is a validated enum",
            expires_on: null,
            author: null,
            source: "carry_over",
            carried_from_scan_on: "2026-11-20T09:00:00.000Z",
            created_on: "2026-12-01T13:31:00.000Z",
          },
          {
            id: "r-1",
            state: "confirmed",
            note: null,
            expires_on: null,
            author: { id: "user-1", name: "John Doe" },
            source: "user",
            carried_from_scan_on: null,
            created_on: "2026-11-20T15:00:00.000Z",
          },
        ],
      }),
    });
    await scans.gotoFinding();

    const history = page.getByRole("list", { name: "Review history" });
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history.getByRole("listitem").first()).toContainText(
      "False positive",
    );
    await expect(history.getByRole("listitem").first()).toContainText(
      "Reviewed in the scan of Nov 20, 2026",
    );
    await expect(history.getByRole("listitem").first()).toContainText(
      "q is a validated enum",
    );
    await expect(history.getByRole("listitem").nth(1)).toContainText(
      "Confirmed by John Doe",
    );
  });
});

test.describe("AI scan finished notification", () => {
  test("links to the scan page", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await page.route(/\/api\/notifications(\?|$)/, (route) =>
      route.fulfill({
        json: {
          data: [
            {
              id: "n-ai",
              title: "AI scan finished",
              description:
                "The AI scan of web-frontend finished with 2 findings.",
              type: "info",
              content_type: "ai_scan_finished",
              content: {
                organization_id: "org-123",
                project_id: "proj-2",
                ai_scan_id: "scan-1",
                status: "finished",
                finding_count: 2,
              },
            },
          ],
          page: 0,
          entry_count: 1,
          entries_per_page: 100,
          total_entries: 1,
          total_pages: 1,
          matching_count: 1,
          filter_count: {},
          status: "success",
        },
      }),
    );
    await scans.goto("proj-2");
    await page.getByRole("button", { name: "Notifications" }).click();

    const item = page
      .getByRole("dialog", { name: "Notifications" })
      .getByRole("listitem")
      .filter({ hasText: "AI scan finished" });
    await expect(item).toContainText(
      "The AI scan of web-frontend finished with 2 findings.",
    );
    await item.getByRole("link", { name: "Open the AI scan" }).click();
    await expect(page).toHaveURL(/\/project\/proj-2\/ai-scans\/scan-1$/);
  });
});

describeOnAPhone("On a phone", () => {
  test("the scan page fits", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    await scans.gotoScan();
    await expect(scans.findingRow("F3")).toBeVisible();
    await expectPageSweep(page);
  });

  test("the finding page fits, with the review before the evidence", async ({
    page,
  }) => {
    const long = "/org/:org_id/analyzers/:analyzer_id/".repeat(3);
    const file = `src/${"deeply_nested_module/".repeat(5)}orders.ts`;
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      finding: findingDetail({
        summary: `Anyone can write through ${long}`,
        file,
        source_to_sink: [{ file, line: 30, note: long }],
        citations: [
          { file, start_line: 1, end_line: 1, lines: [long], flag: null },
        ],
      }),
    });
    await scans.gotoFinding();
    const review = page.getByRole("region", { name: "Review" });
    const steps = page.getByRole("list", { name: "Source to sink" });
    const [above, below] = [
      await review.boundingBox(),
      await steps.boundingBox(),
    ];
    expect(above!.y).toBeLessThan(below!.y);
    await expectPageSweep(page);
  });
});
