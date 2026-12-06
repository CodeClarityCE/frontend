import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScan,
  aiScanDetail,
  AiScansPage,
  checkpoint,
} from "./pages/ai-scans.page.mjs";

// An hour and twelve minutes after the running scans below started.
const NOW = new Date("2026-12-01T10:13:00.000Z");

const running = aiScanDetail({
  mode: "unattended",
  status: "running",
  stage: "pass",
  started_on: "2026-12-01T09:01:00.000Z",
  ended_on: null,
  progress: {
    stage: "pass",
    elapsedMs: 60_000,
    driverMs: 0,
    hypothesesLeft: 3,
    currentPass: 2,
    maxPasses: 12,
    estimateMs: 35 * 60_000,
    hypothesis: { key: "H4", summary: "Search input reaches SQL" },
  },
});

// The service answers an unattended scan's checkpoints itself: no person, no marks.
const unattendedCheckpoints = [
  checkpoint({
    id: "cp-1",
    seq: 1,
    kind: "recon",
    view: { ...(checkpoint()["view"] as object), seq: 1, kind: "recon" },
    decision: { kind: "recon" },
    answered_by: null,
  }),
  checkpoint({ decision: { kind: "triage" }, answered_by: null }),
  checkpoint({
    id: "cp-3",
    seq: 3,
    kind: "iteration",
    view: {
      ...(checkpoint()["view"] as object),
      seq: 3,
      kind: "iteration",
      hypothesis: "H1",
      pass: 1,
      passMax: 12,
    },
    decision: { kind: "iteration", action: "continue" },
    answered_by: null,
  }),
];

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("AI scan Live tab", () => {
  test("an unattended scan shows its progress, current step and pass decisions as it runs", async ({
    page,
  }) => {
    await page.clock.install({ time: NOW });
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: running,
      checkpoints: unattendedCheckpoints,
    });
    await scans.gotoScan("?tab=live");

    const live = page.getByRole("tabpanel", { name: "Live" });
    await expect(live).toContainText(
      "Iteration pass 2/12 on H4: Search input reaches SQL",
    );
    await expect(
      live.getByRole("list", { name: "Progress" }).getByRole("listitem"),
    ).toHaveText([
      "Elapsed 1 h 12 min",
      "Driver time 0 s",
      "3 hypotheses left",
      "Pass 2 of 12",
      "About 35 min left",
    ]);

    const entries = scans.timeline.getByRole("listitem").filter({
      has: page.getByRole("heading"),
    });
    await expect(entries).toHaveCount(3);
    await expect(entries.nth(0)).toContainText("Recon checkpoint");
    await expect(entries.nth(0)).toContainText("Kept every slice");
    await expect(entries.nth(1)).toContainText(
      "Went on with the suggested picks",
    );
    await expect(entries.nth(2)).toContainText(
      "Iteration checkpoint, pass 1/12",
    );
    await expect(entries.nth(2)).toContainText(
      "H1 Admin route skips the role check: Continue",
    );
    for (const i of [0, 1, 2]) {
      await expect(entries.nth(i)).toContainText("The scan (unattended)");
    }
    await expectNoAxeViolations(page);
  });

  test("a companion scan's timeline lists answered checkpoints with marks and deciders", async ({
    page,
  }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      checkpoints: [
        checkpoint(),
        checkpoint({
          id: "cp-4",
          seq: 4,
          kind: "findings",
          view: {
            ...(checkpoint()["view"] as object),
            seq: 4,
            kind: "findings",
            items: [
              { id: "F3", type: "finding", summary: "SQL from the query" },
            ],
          },
          decision: {
            kind: "findings",
            accepted: ["F3"],
            guidance: [
              { target: { kind: "finding", id: "F3" }, text: "Fix in v2" },
            ],
            marks: { F3: "typed" },
          },
          answered_by: { id: "user-2", name: "Ada Admin" },
          answered_on: "2026-12-01T12:00:00.000Z",
        }),
      ],
    });
    await scans.gotoScan("?tab=live");

    const triage = scans.timeline.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "Triage checkpoint" }),
    });
    await expect(triage).toContainText("Mo Derator");
    const h1 = triage.getByRole("listitem").filter({ hasText: "H1" });
    await expect(h1).toContainText("Accepted");
    await expect(h1).toContainText("Suggested");
    const h2 = triage.getByRole("listitem").filter({ hasText: "H2" });
    await expect(h2).toContainText("Rejected");
    await expect(h2).toContainText("Typed");

    const findings = scans.timeline.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "Findings checkpoint" }),
    });
    await expect(findings).toContainText("Ada Admin");
    await expect(findings).toContainText(
      "F3 SQL from the query: Accepted as Confirmed",
    );
    await expect(findings).toContainText("Note: Fix in v2");

    // A finished scan has no current step and no live estimate.
    const live = page.getByRole("tabpanel", { name: "Live" });
    await expect(live).toContainText("This scan finished");
    await expect(live).not.toContainText("left");
    await expectNoAxeViolations(page);
  });

  test("a waiting checkpoint is named above the timeline", async ({ page }) => {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: aiScanDetail({
        status: "waiting_for_user",
        stage: "checkpoint:triage",
        ended_on: null,
      }),
      checkpoints: [
        checkpoint({
          status: "waiting",
          decision: null,
          answered_by: null,
          answered_on: null,
        }),
      ],
    });
    await scans.gotoScan("?tab=live");

    const live = page.getByRole("tabpanel", { name: "Live" });
    await expect(
      live.getByRole("region", { name: "Waiting for an answer" }),
    ).toContainText("Triage checkpoint");
    await expect(live).toContainText("No checkpoint answered yet.");
  });

  test("refreshes every 5 seconds while the scan is active and stops once it ended", async ({
    page,
  }) => {
    await page.clock.install({ time: NOW });
    const scans = new AiScansPage(page);
    const finished = aiScanDetail({
      mode: "unattended",
      started_on: "2026-12-01T09:01:00.000Z",
    });
    await scans.signInWithScans({
      scanReads: [running, running, finished],
      checkpoints: unattendedCheckpoints,
    });
    await scans.gotoScan("?tab=live");
    const live = page.getByRole("tabpanel", { name: "Live" });
    await expect(live).toContainText("Iteration pass 2/12");
    expect(scans.reads.scan).toBe(1);

    await page.clock.runFor(5_000);
    await expect.poll(() => scans.reads.scan).toBe(2);
    await expect.poll(() => scans.reads.checkpoints).toBe(2);
    await page.clock.runFor(5_000);
    await expect(live).toContainText("This scan finished");
    await expect.poll(() => scans.reads.checkpoints).toBe(3);

    await page.clock.runFor(60_000);
    expect(scans.reads.scan).toBe(3);
    expect(scans.reads.checkpoints).toBe(3);
  });
});

test.describe("AI scans section polling", () => {
  test("refreshes the list while a scan is active and stops at a final state", async ({
    page,
  }) => {
    await page.clock.install({ time: NOW });
    const scans = new AiScansPage(page);
    const active = aiScan({
      status: "running",
      stage: "pass",
      ended_on: null,
      progress: {
        currentPass: 2,
        maxPasses: 12,
        hypothesis: { key: "H4", summary: "Search input reaches SQL" },
      },
    });
    await scans.signInWithScans({ scanList: [[active], [aiScan()]] });
    await scans.goto("proj-2");

    const row = scans.section.getByRole("listitem");
    await expect(row).toContainText("Iteration pass 2/12 on H4");
    await page.clock.runFor(5_000);
    await expect(row).toContainText("Finished");
    await expect(row).not.toContainText("Iteration pass");

    await page.clock.runFor(60_000);
    expect(scans.reads.list).toBe(2);
  });
});
