import { expect, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScan,
  aiScanDetail,
  AiScansPage,
  checkpoint,
  hypothesis,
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
      "Investigation: pass 2/12 on H4: Search input reaches SQL",
    );
    await expect(
      live.getByRole("list", { name: "Progress" }).getByRole("listitem"),
    ).toHaveText([
      "Elapsed 1 h 12 min",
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
    await expect(entries.nth(2)).toContainText("Iteration checkpoint");
    await expect(entries.nth(2)).toContainText(
      "H1 Admin route skips the role check: Investigate",
    );
    for (const i of [0, 1, 2]) {
      await expect(entries.nth(i)).toContainText("The scan (unattended)");
    }
    await expectNoAxeViolations(page);
  });

  test("triage shows the slice it is on, the last model response and the hypotheses as they arrive", async ({
    page,
  }) => {
    await page.clock.install({ time: NOW });
    const triage = (slicesDone: number, found: number) =>
      aiScanDetail({
        status: "running",
        stage: "triage",
        started_on: "2026-12-01T09:01:00.000Z",
        ended_on: null,
        progress: {
          stage: "triage",
          hypothesesCap: 10,
          hypothesesFound: found,
          slicesDone,
          slicesTotal: 21,
          slice: { key: `S${slicesDone + 1}`, title: "Organizations" },
          inputTokens: 12345,
          outputTokens: 678,
          lastResponseAt: "2026-12-01T10:12:48.000Z",
        },
      });
    const proposed = (key: string, summary: string) =>
      hypothesis(key, { summary, status: "proposed" });
    const first = proposed("H1", "Login has no rate limit");
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scanReads: [triage(10, 1), triage(11, 2)],
      checkpoints: [checkpoint({ kind: "recon", decision: { kind: "recon" } })],
      hypothesisReads: [
        [first],
        [first, proposed("H2", "Owner can leave the organization")],
      ],
    });
    await scans.gotoScan("?tab=live");

    const live = page.getByRole("tabpanel", { name: "Live" });
    await expect(live).toContainText("Triage: slice 11 of 21");
    await expect(live).toContainText("S11 Organizations");
    await expect(
      live.getByRole("progressbar", { name: "10 of 21 slices triaged" }),
    ).toBeVisible();
    await expect(live).toContainText(/Last model response \d+ s ago/);
    await expect(live).toContainText(
      "Up to 10 hypotheses will be investigated",
    );
    await expect(live).not.toContainText("12,345");

    // The list is read only once opened.
    expect(scans.reads.hypotheses).toBe(0);
    await live.getByRole("button", { name: "1 hypothesis so far" }).click();
    const items = live
      .getByRole("list", { name: "Hypotheses" })
      .getByRole("listitem");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("H1 Login has no rate limit");
    await expect(items.first()).toContainText(
      "S1 HTTP server, Severity high (estimated), Confidence medium",
    );
    await expectNoAxeViolations(page);

    await page.clock.runFor(5_000);
    await expect(live).toContainText("Triage: slice 12 of 21");
    await expect(
      live.getByRole("button", { name: "2 hypotheses so far" }),
    ).toBeVisible();
    await expect(items).toHaveCount(2);

    await page.getByRole("tab", { name: "Details" }).click();
    await expect(page.getByRole("tabpanel", { name: "Details" })).toContainText(
      "12,345 in, 678 out",
    );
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
    // Several decisions fold into one line until opened.
    await expect(triage.getByRole("listitem")).toHaveCount(0);
    await triage
      .getByRole("button", { name: "1 accepted, 1 rejected" })
      .click();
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
    await findings.getByRole("button", { name: "1 confirmed, 1 note" }).click();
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
    await expect(live).toContainText("Investigation: pass 2/12");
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

test.describe("AI scan investigation queue", () => {
  const rows = [
    hypothesis("H1", { queue: 2 }),
    hypothesis("H2", { status: "not-picked" }),
    hypothesis("H3", { status: "stopped", passes: 6, stop: "nothing-new" }),
    hypothesis("H4", { status: "iterating" }),
    hypothesis("H9", { queue: 1 }),
  ];
  const companion = { ...running, mode: "companion" };

  async function open(
    page: Page,
    options: Parameters<AiScansPage["signInWithScans"]>[0] = {},
  ) {
    const scans = new AiScansPage(page);
    await scans.signInWithScans({
      scan: companion,
      checkpoints: [checkpoint()],
      hypothesisReads: [rows],
      role: 2,
      ...options,
    });
    await scans.gotoScan("?tab=live");
    const queue = page.getByRole("region", { name: "Investigation queue" });
    await expect(queue).toBeVisible();
    return { scans, queue };
  }

  test("shows what runs now, what comes next in order and what is done", async ({
    page,
  }) => {
    const { queue } = await open(page);
    await expect(
      queue.getByRole("list", { name: "Investigating now" }),
    ).toContainText("Summary of H4");
    const next = queue
      .getByRole("list", { name: "Up next (2)" })
      .getByRole("listitem");
    await expect(next).toHaveCount(2);
    await expect(next.nth(0)).toContainText("H9");
    await expect(next.nth(1)).toContainText("H1");
    await expect(queue).not.toContainText("H2");
    await queue.getByRole("button", { name: "Done (1)" }).click();
    await expect(queue.getByRole("list", { name: "Done" })).toContainText(
      "6 passes, nothing new came up",
    );
    await expectNoAxeViolations(page);
  });

  test("opens a hypothesis to its reasoning, and keeps it open across refreshes", async ({
    page,
  }) => {
    const { scans, queue } = await open(page);
    await expect(queue).not.toContainText("Reasoning of");
    await queue.getByRole("button", { name: "Summary of H9" }).click();
    await expect(queue).toContainText("Reasoning of H9");
    await expect(queue).toContainText(
      "Attack type authentication, confidence medium",
    );
    await expectNoAxeViolations(page);
    const before = scans.reads.hypotheses;
    await expect
      .poll(() => scans.reads.hypotheses, { timeout: 10_000 })
      .toBeGreaterThan(before);
    await expect(queue).toContainText("Reasoning of H9");

    await queue.getByRole("button", { name: "Done (1)" }).click();
    await queue.getByRole("button", { name: "Summary of H3" }).click();
    await expect(queue).toContainText("Reasoning of H3");
  });

  test("skips the running and a queued hypothesis, and takes one back", async ({
    page,
  }) => {
    const { scans, queue } = await open(page);
    await queue.getByRole("button", { name: "Skip H4" }).click();
    await expect(queue).toContainText(
      "Stops after this pass, skipped by Mo Derator",
    );
    await queue.getByRole("button", { name: "Skip H9" }).click();
    await expect(queue).toContainText(
      "Will not be investigated, skipped by Mo Derator",
    );
    await expectNoAxeViolations(page);
    await queue.getByRole("button", { name: "Undo skipping H9" }).click();
    await expect(queue.getByRole("button", { name: "Skip H9" })).toBeVisible();
    expect(scans.skips).toEqual([
      { key: "H4", skipped: true },
      { key: "H9", skipped: true },
      { key: "H9", skipped: false },
    ]);
  });

  test("says when the scan is already done with a hypothesis", async ({
    page,
  }) => {
    const { queue } = await open(page, {
      skipError: {
        status_code: 409,
        status: "failure",
        error_code: "AiScanHypothesisNotQueued",
        error_message: "Too late",
      },
    });
    await queue.getByRole("button", { name: "Skip H4" }).click();
    await expect(
      page.getByText("The scan is already done with H4"),
    ).toBeVisible();
  });

  test("a member sees the queue without Skip", async ({ page }) => {
    const { queue } = await open(page, { role: 3 });
    await expect(queue).toContainText("Summary of H4");
    await expect(queue.getByRole("button", { name: /Skip/ })).toHaveCount(0);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { queue } = await open(page);
    await expect(queue.getByRole("button", { name: "Skip H4" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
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
    await expect(row).toContainText("Investigation: pass 2/12 on H4");
    await page.clock.runFor(5_000);
    await expect(row).toContainText("Finished");
    await expect(row).not.toContainText("Investigation: pass");

    await page.clock.runFor(60_000);
    expect(scans.reads.list).toBe(2);
  });
});
