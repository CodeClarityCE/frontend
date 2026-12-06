import { expect, test } from "@playwright/test";

import { aiScan, aiScanDetail, AiScansPage } from "./pages/ai-scans.page.mjs";

// The notification the service sends a scan's starter when a checkpoint waits.
const checkpointNotification = {
  id: "n-cp",
  title: "AI scan waiting for you",
  description:
    "The AI scan of web-frontend is waiting for your answer at its triage checkpoint.",
  type: "info",
  content_type: "ai_scan_checkpoint",
  content: {
    organization_id: "org-123",
    project_id: "proj-2",
    project_name: "web-frontend",
    ai_scan_id: "scan-1",
    checkpoint_id: "cp-2",
    kind: "triage",
    waiting_since: "2026-12-02T08:00:00.000Z",
  },
};

function notificationsPage(data: unknown[]): Record<string, unknown> {
  return {
    data,
    page: 0,
    entry_count: data.length,
    entries_per_page: 100,
    total_entries: data.length,
    total_pages: 1,
    matching_count: data.length,
    filter_count: {},
    status: "success",
  };
}

const waiting = {
  status: "waiting_for_user",
  stage: "checkpoint:triage",
  ended_on: null,
  waiting_since: "2026-12-02T08:00:00.000Z",
};

test.describe("Getting the starter's attention at a checkpoint", () => {
  test("a checkpoint notification appears within a minute and opens the Live tab", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-12-02T08:00:00Z") });
    const scans = new AiScansPage(page);
    await scans.signInWithScans();
    let reads = 0;
    await page.route(/\/api\/notifications(\?|$)/, (route) => {
      reads++;
      return route.fulfill({
        json: notificationsPage(reads === 1 ? [] : [checkpointNotification]),
      });
    });
    await scans.goto("proj-2");
    const bell = page.getByRole("button", { name: "Notifications" });
    await expect(bell).toHaveCount(0);

    await page.clock.runFor(60_000);

    await bell.click();
    const item = page
      .getByRole("dialog", { name: "Notifications" })
      .getByRole("listitem")
      .filter({ hasText: "AI scan waiting for you" });
    await expect(item).toContainText(
      "waiting for your answer at its triage checkpoint",
    );
    await item.getByRole("link", { name: "Answer in the Live tab" }).click();
    await expect(page).toHaveURL(
      /\/project\/proj-2\/ai-scans\/scan-1\?tab=live$/,
    );
  });

  test("the project page counts scans waiting for you in the tab title and says since when", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scans: [
        aiScan(waiting),
        aiScan({
          ...waiting,
          id: "scan-2",
          started_by_me: false,
          waiting_since: "2026-12-03T08:00:00.000Z",
        }),
      ],
    });
    await scans.goto("proj-2");

    await expect(scans.section).toContainText(
      "Waiting for you since Dec 2, 2026",
    );
    await expect(scans.section).toContainText(
      "Waiting for an answer since Dec 3, 2026",
    );
    await expect(page).toHaveTitle(/^\(1\) Waiting: /);
  });

  test("the scan page's title says it waits for you until the scan moves on", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-12-02T09:00:00Z") });
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scanReads: [
        aiScanDetail(waiting),
        aiScanDetail({ status: "running", stage: "apply" }),
      ],
    });
    await scans.gotoScan("?tab=live");
    await expect(page).toHaveTitle(/^\(1\) Waiting: /);

    await page.clock.runFor(5_000);

    await expect(page).not.toHaveTitle(/Waiting/);
  });
});
