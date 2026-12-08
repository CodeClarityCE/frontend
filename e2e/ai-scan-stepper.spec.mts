import { expect, type Locator, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { aiScanDetail, AiScansPage } from "./pages/ai-scans.page.mjs";

const steps = (page: Page): Locator =>
  page.getByRole("list", { name: "Scan steps" }).getByRole("listitem");
const current = (page: Page): Locator =>
  page.getByRole("list", { name: "Scan steps" }).locator("[aria-current=step]");

const investigating = aiScanDetail({
  status: "running",
  stage: "pass",
  ended_on: null,
  progress: {
    stage: "pass",
    hypothesesLeft: 3,
    currentPass: 2,
    maxPasses: 12,
    hypothesis: { key: "H4", summary: "Search input reaches SQL" },
  },
});

test.describe("AI scan stepper", () => {
  test("shows the steps done, the current one and those to come on every tab", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scan: investigating });
    await scans.gotoScan();

    await expect(steps(page)).toHaveText([
      /Recon, done/,
      /Triage, done/,
      /Investigation, in progress.*H4, pass 2 of up to 12/,
      /Findings, to come/,
    ]);
    await expect(current(page)).toHaveCount(1);
    await page.getByRole("tab", { name: "Details" }).click();
    await expect(current(page)).toContainText("Investigation");

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
  });

  test("moves on as the scan does, and goes away when it finishes", async ({
    page,
  }) => {
    await page.clock.install();
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scanReads: [
        investigating,
        aiScanDetail({ status: "running", stage: "merge", ended_on: null }),
        aiScanDetail(),
      ],
    });
    await scans.gotoScan();

    await expect(current(page)).toContainText("Investigation");
    await page.clock.runFor(5000);
    await expect(current(page)).toContainText("Findings");
    await page.clock.runFor(5000);
    await expect(steps(page)).toHaveCount(0);
  });

  test("a scan waiting for an answer leads to the Live tab", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: aiScanDetail({
        status: "waiting_for_user",
        stage: "checkpoint:triage",
        ended_on: null,
      }),
    });
    await scans.gotoScan();

    await expect(current(page)).toContainText("Triage");
    await expectNoAxeViolations(page);
    await current(page)
      .getByRole("link", { name: "Waiting for an answer" })
      .click();
    await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("a queued scan has no current step yet", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: aiScanDetail({
        status: "queued",
        started_on: null,
        ended_on: null,
      }),
    });
    await scans.gotoScan();

    await expect(steps(page)).toHaveCount(4);
    await expect(current(page)).toHaveCount(0);
  });
});

describeOnAPhone("On a phone", () => {
  test("the stepper fits", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({ scan: investigating });
    await scans.gotoScan();
    await expect(current(page)).toContainText("H4, pass 2 of up to 12");
    await expectPageSweep(page);
  });
});
