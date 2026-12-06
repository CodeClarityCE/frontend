import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { aiScan, aiScanDetail, AiScansPage } from "./pages/ai-scans.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

const running = {
  status: "running",
  stage: "triage",
  ended_on: null,
  finding_count: 0,
  new_finding_count: 0,
};

test.describe("Stopping an AI scan", () => {
  test("a moderator stops a running scan from its page after confirming", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 2,
      scanReads: [
        aiScanDetail(running),
        aiScanDetail({ ...running, status: "stopped" }),
      ],
    });
    await scans.gotoScan();

    await page.getByRole("button", { name: /^Stop the AI scan of/ }).click();
    const confirm = page.getByRole("alertdialog", {
      name: "Stop this AI scan?",
    });
    await expect(confirm).toContainText("Its findings are kept");
    await expectNoAxeViolations(page);

    // Cancel sends nothing.
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    expect(scans.stops).toEqual([]);

    await page.getByRole("button", { name: /^Stop the AI scan of/ }).click();
    await confirm.getByRole("button", { name: "Stop the scan" }).click();
    await expect.poll(() => scans.stops).toEqual(["scan-1"]);
    await expect(page.getByText("Stopped").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Stop the AI scan of/ }),
    ).toHaveCount(0);
  });

  test("a moderator stops a waiting scan from the project's list", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 2,
      scans: [
        aiScan({
          ...running,
          status: "waiting_for_user",
          stage: "checkpoint:triage",
        }),
      ],
    });
    await scans.goto("proj-2");

    const row = scans.section.getByRole("listitem");
    await row.getByRole("button", { name: /^Stop the AI scan of/ }).click();
    await page
      .getByRole("alertdialog", { name: "Stop this AI scan?" })
      .getByRole("button", { name: "Stop the scan" })
      .click();
    await expect.poll(() => scans.stops).toEqual(["scan-1"]);
  });

  test("an answered scan waiting for a free slot shows it, with Stop and no queue place", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 2,
      scans: [
        aiScan({
          ...running,
          status: "queued",
          stage: "apply",
          started_on: "2026-12-01T09:00:00.000Z",
          queue_position: 1,
        }),
      ],
    });
    await scans.goto("proj-2");

    const row = scans.section.getByRole("listitem");
    await expect(row).toContainText(
      "Answer saved, waiting for a free scan slot to go on",
    );
    await expect(row).not.toContainText("in queue");
    await expect(row.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await expect(
      row.getByRole("button", { name: /^Stop the AI scan of/ }),
    ).toBeVisible();
  });

  test("a USER sees no Stop button", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      role: 3,
      scans: [aiScan(running)],
      scan: aiScanDetail(running),
    });
    await scans.goto("proj-2");
    await expect(scans.section.getByRole("listitem")).toContainText("Running");
    await expect(page.getByRole("button", { name: /^Stop/ })).toHaveCount(0);

    await scans.gotoScan();
    await expect(page.getByText("Running").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Stop/ })).toHaveCount(0);
  });
});
