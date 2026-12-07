import { expect, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScanDetail,
  AiScansPage,
  checkpoint,
} from "./pages/ai-scans.page.mjs";

const waitingScan = (kind: string): Record<string, unknown> =>
  aiScanDetail({
    status: "waiting_for_user",
    stage: `checkpoint:${kind}`,
    ended_on: null,
    progress: { elapsedMs: 600_000, driverMs: 30_000, hypothesesLeft: 4 },
  });

// A waiting triage checkpoint: H2 is a rule duplicate of H1, H3 overlaps H1.
const triage = checkpoint({
  id: "cp-2",
  status: "waiting",
  decision: null,
  answered_by: null,
  answered_on: null,
  view: {
    ...(checkpoint()["view"] as object),
    items: [
      {
        id: "H1",
        type: "hypothesis",
        summary: "Admin route skips the role check",
        slice: "S1",
        focus: "access-control",
        severity: "high",
        confidence: "high",
        why: { explanation: "The admin router mounts before the role check." },
      },
      {
        id: "H2",
        type: "hypothesis",
        summary: "Admin pages reachable without the admin role",
        slice: "S1",
        focus: "access-control",
        severity: "high",
        confidence: "medium",
        overlap: ["= H1"],
        suggestion: { action: "reject", rule: "same slice and focus as H1" },
      },
      {
        id: "H3",
        type: "hypothesis",
        summary: "Login has no rate limit",
        severity: "medium",
        confidence: "low",
        overlap: ["~ H1"],
        suggestion: {
          action: "reject",
          rule: "overlaps H1, which is iterated",
        },
      },
      {
        id: "H4",
        type: "hypothesis",
        summary: "Search input reaches SQL",
        severity: "medium",
        confidence: "medium",
      },
    ],
  },
});

const answeredElsewhere = {
  ...triage,
  status: "answered",
  decision: { kind: "triage", reject: ["H2", "H3"] },
  answered_by: { id: "user-2", name: "Ada Admin" },
  answered_on: "2026-12-01T09:40:00.000Z",
};

async function openWaiting(
  page: Page,
  options: Parameters<AiScansPage["signInWithScans"]>[0] = {},
): Promise<AiScansPage> {
  const scans = new AiScansPage(page);
  await scans.signInWithScans({
    scan: waitingScan("triage"),
    checkpoints: [triage],
    role: 2,
    ...options,
  });
  await scans.gotoScan("?tab=live");
  await expect(scans.answerTable).toBeVisible();
  return scans;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Answering a checkpoint", () => {
  test("shows one row per item with suggestions first and duplicates folded", async ({
    page,
  }) => {
    const scans = await openWaiting(page);
    const rows = scans.answerTable.getByRole("row");
    // Header, then H3 (suggested), H1 (high, high) with H2 folded, H4.
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(1)).toContainText("H3");
    await expect(rows.nth(1)).toContainText("overlaps H1, which is iterated");
    await expect(
      rows.nth(1).getByRole("combobox", { name: "Decision for H3" }),
    ).toHaveValue("reject");
    await expect(rows.nth(2)).toContainText("H1");
    await expect(rows.nth(3)).toContainText("H4");

    await rows.nth(2).getByRole("button", { name: "+1 duplicates" }).click();
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(3)).toContainText("H2");
    await expect(rows.nth(3)).toContainText("same slice and focus as H1");

    await expect(
      page.getByRole("button", { name: "Apply 4 decisions" }),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("Enter outside a text field applies every suggestion marked suggested", async ({
    page,
  }) => {
    const scans = await openWaiting(page);
    // Enter in a field of the table changes nothing.
    await scans.answerTable
      .getByRole("combobox", { name: "Decision for H4" })
      .press("Enter");
    expect(scans.answers).toHaveLength(0);

    // A click on plain text leaves focus on the page itself.
    await page.getByText(/^Triage checkpoint\. Applying/).click();
    await page.keyboard.press("Enter");
    await expect.poll(() => scans.answers.length).toBe(1);
    const answer = scans.answers[0]!;
    expect(answer.checkpoint).toBe("cp-2");
    expect(answer["decision"]).toEqual({
      kind: "triage",
      reject: ["H2", "H3"],
      // Rows with no suggestion that nobody changed carry no mark.
      marks: { H2: "suggested", H3: "suggested" },
    });
    expect(answer["why_count"]).toBe(0);
    expect(answer["decision_ms"]).toEqual(expect.any(Number));
  });

  test("an override is marked typed and the why sheets opened are counted", async ({
    page,
  }) => {
    const scans = await openWaiting(page);
    await scans.answerTable
      .getByRole("combobox", { name: "Decision for H4" })
      .selectOption("accept");

    await scans.answerTable.getByRole("button", { name: "Why H1" }).click();
    const sheet = page.getByRole("dialog", { name: "H1" });
    await expect(sheet).toContainText(
      "The admin router mounts before the role check.",
    );
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await page.getByRole("button", { name: "Apply 4 decisions" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "triage",
      accept: ["H4"],
      reject: ["H2", "H3"],
      marks: { H2: "suggested", H3: "suggested", H4: "typed" },
    });
    expect(scans.answers[0]!["why_count"]).toBe(1);
  });

  test("the why sheet shows a finding's explanation, source to sink and citations", async ({
    page,
  }) => {
    const findings = checkpoint({
      id: "cp-9",
      seq: 9,
      kind: "findings",
      status: "waiting",
      decision: null,
      answered_by: null,
      answered_on: null,
      view: {
        ...(checkpoint()["view"] as object),
        seq: 9,
        kind: "findings",
        items: [
          {
            id: "F3",
            type: "finding",
            summary: "Order search builds SQL from the query string",
            severity: "high",
            confidence: "high",
            verdict: "confirmed",
            location: "src/db/orders.ts:12",
            also: ["F7"],
            suggestion: {
              action: "accept",
              rule: "verifier confirmed, citations clean",
            },
            why: {
              explanation: "The q parameter reaches a raw query.",
              sourceToSink: [
                {
                  file: "src/routes/orders.ts",
                  line: 30,
                  description: "req.query.q is read",
                },
              ],
              citations: [
                {
                  file: "src/db/orders.ts",
                  startLine: 12,
                  endLine: 12,
                  quote: "return db.query(sql + q);",
                },
              ],
              citationFlags: [
                { citation: 0, flag: "quote-mismatch", detail: "" },
              ],
            },
          },
        ],
      },
    });
    const scans = await openWaiting(page, {
      scan: waitingScan("findings"),
      checkpoints: [findings],
    });
    const row = scans.answerTable.getByRole("row").nth(1);
    await expect(row).toContainText("F3, also F7");
    await expect(row).toContainText("src/db/orders.ts:12");
    await expect(
      row.getByRole("combobox", { name: "Decision for F3" }),
    ).toHaveValue("accept");

    await row.getByRole("button", { name: "Why F3" }).click();
    const sheet = page.getByRole("dialog", { name: "F3" });
    await expect(sheet).toContainText("The q parameter reaches a raw query.");
    await expect(
      sheet.getByRole("list", { name: "Source to sink" }),
    ).toContainText("src/routes/orders.ts:30 req.query.q is read");
    await expect(sheet).toContainText("return db.query(sql + q);");
    await expect(sheet).toContainText("Citation 1: quoted lines not found");
    await expectNoAxeViolations(page);
  });

  test("a second answer gets 409 and the checkpoint is swapped with a toast", async ({
    page,
  }) => {
    const scans = await openWaiting(page, {
      checkpointReads: [[triage], [answeredElsewhere]],
      answerError: {
        status_code: 409,
        status: "failure",
        error_code: "CheckpointAlreadyAnswered",
        error_message: "This checkpoint was already answered.",
      },
    });
    await page.getByRole("button", { name: "Apply 4 decisions" }).click();
    await expect(
      page.getByText(/Ada Admin answered this checkpoint/),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Waiting for an answer" }),
    ).toBeHidden();
    await expect(scans.timeline).toContainText("Ada Admin");
  });

  test("a checkpoint answered elsewhere is swapped in place on the next poll", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-12-01T09:45:00.000Z") });
    const scans = await openWaiting(page, {
      scanReads: [
        waitingScan("triage"),
        aiScanDetail({ status: "running", stage: "apply", ended_on: null }),
      ],
      checkpointReads: [[triage], [answeredElsewhere]],
    });
    await page.clock.runFor(5_000);
    await expect(
      page.getByText(/Ada Admin answered this checkpoint/),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Waiting for an answer" }),
    ).toBeHidden();
    expect(scans.answers).toHaveLength(0);
  });

  test("a long checkpoint pages its rows and still applies every decision", async ({
    page,
  }) => {
    const items = Array.from({ length: 25 }, (_, i) => ({
      id: `F${i + 1}`,
      type: "finding",
      summary: `Finding number ${i + 1}`,
      severity: "low",
    }));
    const findings = checkpoint({
      id: "cp-9",
      kind: "findings",
      status: "waiting",
      decision: null,
      answered_by: null,
      answered_on: null,
      view: { ...(checkpoint()["view"] as object), kind: "findings", items },
    });
    const scans = await openWaiting(page, {
      scan: waitingScan("findings"),
      checkpoints: [findings],
    });
    const rows = scans.answerTable.getByRole("row");
    await expect(rows).toHaveCount(21);
    await page
      .getByRole("navigation", { name: "Checkpoint pages" })
      .getByRole("button", { name: "Next" })
      .click();
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(5)).toContainText("F25");
    await scans.answerTable
      .getByRole("combobox", { name: "Decision for F25" })
      .selectOption("reject");
    await page.getByRole("button", { name: "Apply 25 decisions" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "findings",
      rejected: ["F25"],
      marks: { F25: "typed" },
    });
  });

  for (const width of [1280, 1024, 390]) {
    test(`a recon checkpoint is readable at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const path =
        "src/codeclarity_modules/vulnerability_instances/organization-vulnerabilities.controller.ts";
      const recon = checkpoint({
        id: "cp-1",
        kind: "recon",
        status: "waiting",
        decision: null,
        answered_by: null,
        answered_on: null,
        view: {
          ...(checkpoint()["view"] as object),
          kind: "recon",
          items: [
            {
              id: "C1",
              type: "gap",
              summary: "route in test/fixtures.ts is in no slice",
              entryPoints: "test/fixtures.ts",
            },
            {
              id: "S1",
              type: "slice",
              summary: "Members filter vulnerabilities through hand-built SQL.",
              exposure: "network-login",
              entryPoints: `${path} +9 more`,
              why: { explanation: "ranked 1 of 1" },
            },
          ],
        },
      });
      const scans = await openWaiting(page, {
        scan: waitingScan("recon"),
        checkpoints: [recon],
      });
      const rows = scans.answerTable.getByRole("row");
      // The slice to decide on comes before the coverage gap.
      await expect(rows.nth(1)).toContainText("Signed-in users");
      await expect(rows.nth(1)).toContainText(`${path} +9 more`);
      await expect(rows.nth(2)).toContainText("Not in any slice");
      await expect(
        page.getByText(
          "Each slice (S) is a part of your code the scan examines. Coverage gaps (C) are files no slice includes.",
        ),
      ).toBeVisible();

      // The decision shows in full, and nothing needs sideways scrolling.
      const decision = rows
        .nth(1)
        .getByRole("combobox", { name: "Decision for S1" });
      await decision.scrollIntoViewIfNeeded();
      await expect(decision).toBeInViewport({ ratio: 1 });
      const box = (await decision.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(96);
      await expect(
        rows.nth(1).getByRole("button", { name: "Why S1" }),
      ).toBeInViewport({ ratio: 1 });
      const hidden = await scans.answerTable.evaluate(
        (t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth,
      );
      expect(hidden).toBe(0);
      await expectNoAxeViolations(page);
    });
  }

  test("a suggestion's caption pushes nothing off a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const scans = await openWaiting(page);
    const why = scans.answerTable.getByRole("button", { name: "Why H1" });
    await why.evaluate((b) => b.scrollIntoView({ block: "center" }));
    await expect(why).toBeInViewport({ ratio: 1 });
    const hidden = await scans.answerTable.evaluate(
      (t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth,
    );
    expect(hidden).toBe(0);
  });

  test("a USER sees the waiting checkpoint but cannot answer it", async ({
    page,
  }) => {
    const scans = await openWaiting(page, { role: 3 });
    await expect(scans.answerTable.getByRole("combobox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Apply/ })).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Waiting for an answer" }),
    ).toContainText("A moderator or admin of the organization can answer it.");
    await page.getByText(/^Triage checkpoint\. Applying/).click();
    await page.keyboard.press("Enter");
    expect(scans.answers).toHaveLength(0);
  });
});
