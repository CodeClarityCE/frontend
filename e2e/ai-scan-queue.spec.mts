import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { aiScan, AiScansPage } from "./pages/ai-scans.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

const queued = aiScan({
  status: "queued",
  started_on: null,
  ended_on: null,
  finding_count: 0,
  new_finding_count: 0,
  queue_position: 3,
});

test.describe("AI scan queue and limits", () => {
  test("a queued scan shows its place and a moderator cancels it", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scanList: [
        [queued],
        [aiScan({ status: "stopped", queue_position: null })],
      ],
    });
    await scans.goto("proj-2");

    const row = scans.section.getByRole("listitem");
    await expect(row).toContainText("Queued");
    await expect(row).toContainText("3rd in queue");
    await expectNoAxeViolations(page);
    await expectPageSweep(page);

    await row.getByRole("button", { name: "Cancel" }).click();

    await expect.poll(() => scans.stops).toEqual(["scan-1"]);
    await expect(row).toContainText("Stopped");
    await expect(row).not.toContainText("in queue");
  });

  test("a USER sees the place but cannot cancel", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scans: [queued], role: 3 });
    await scans.goto("proj-2");

    const row = scans.section.getByRole("listitem");
    await expect(row).toContainText("3rd in queue");
    await expect(row.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  });

  test("a start refused for the project links to its active scan", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      startError: {
        status_code: 409,
        status: "failure",
        error_code: "AiScanProjectBusy",
        error_message:
          "This project already has an active AI scan: open it, or stop it first.",
        active_scans: [
          {
            id: "scan-9",
            status: "waiting_for_user",
            project_id: "proj-2",
            project_name: "web-frontend",
            created_on: "2026-12-02T08:00:00.000Z",
          },
        ],
      },
    });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    await dialog.getByRole("button", { name: "Start" }).click();

    const refusal = dialog.getByRole("alert");
    await expect(refusal).toContainText(
      "This project already has an active AI scan",
    );
    await expect(
      refusal.getByRole("link", {
        name: /web-frontend, Waiting for an answer/,
      }),
    ).toHaveAttribute("href", "/project/proj-2/ai-scans/scan-9");
    await expectNoAxeViolations(page);
  });

  test("a start refused for the organization names its active scans", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [],
      startError: {
        status_code: 409,
        status: "failure",
        error_code: "AiScanOrgLimitReached",
        error_message:
          "The organization has as many active AI scans as it may run at once: wait for one to end, or stop one.",
        active_scans: [
          {
            id: "scan-7",
            status: "running",
            project_id: "proj-4",
            project_name: "billing",
            created_on: "2026-12-02T08:00:00.000Z",
          },
          {
            id: "scan-8",
            status: "queued",
            project_id: "proj-5",
            project_name: "search",
            created_on: "2026-12-02T09:00:00.000Z",
          },
        ],
      },
    });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();
    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    await dialog.getByRole("button", { name: "Start" }).click();

    const refusal = dialog.getByRole("alert");
    await expect(refusal).toContainText("as many active AI scans");
    await expect(refusal.getByRole("link")).toHaveText([
      /billing, Running/,
      /search, Queued/,
    ]);
    await expect(
      refusal.getByRole("link", { name: /billing/ }),
    ).toHaveAttribute("href", "/project/proj-4/ai-scans/scan-7");
  });

  test("the start dialog warns when the commit already has a finished scan", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      earlierRun: {
        scan_id: "scan-1",
        ended_on: "2026-12-01T13:30:00.000Z",
        endpoint_name: "Lab Ollama",
      },
    });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();

    await expect(
      page.getByRole("dialog", { name: "Start an AI scan" }),
    ).toContainText(
      "This commit was scanned on Dec 1, 2026 with Lab Ollama. Results vary between runs; a new scan is a new run, not a re-check.",
    );
  });

  test("the start dialog has no warning for a commit not scanned yet", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ earlierRun: null });
    await scans.goto("proj-2");
    await scans.section.getByRole("button", { name: "New AI scan" }).click();

    const dialog = page.getByRole("dialog", { name: "Start an AI scan" });
    await expect(dialog.getByLabel("Model endpoint")).toBeVisible();
    await expect(dialog).not.toContainText("This commit was scanned");
  });
});
