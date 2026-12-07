import { expect, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScanDetail,
  AiScansPage,
  checkpoint,
} from "./pages/ai-scans.page.mjs";

const waiting = (kind: string): Record<string, unknown> =>
  aiScanDetail({
    status: "waiting_for_user",
    stage: `checkpoint:${kind}`,
    ended_on: null,
    progress: { elapsedMs: 600_000, driverMs: 30_000, hypothesesLeft: 2 },
  });

const view = (extra: Record<string, unknown>): Record<string, unknown> => ({
  ...(checkpoint()["view"] as object),
  slices: [
    { id: "S1", title: "HTTP server" },
    { id: "S2", title: "User search" },
  ],
  ...extra,
});

const triage = checkpoint({
  id: "cp-2",
  status: "waiting",
  decision: null,
  answered_by: null,
  answered_on: null,
  view: view({
    items: [
      {
        id: "H1",
        type: "hypothesis",
        summary: "Admin route skips the role check",
      },
    ],
  }),
});

const iteration = checkpoint({
  id: "cp-3",
  seq: 3,
  kind: "iteration",
  status: "waiting",
  decision: null,
  answered_by: null,
  answered_on: null,
  view: view({
    seq: 3,
    kind: "iteration",
    hypothesis: "H1",
    pass: 2,
    passMax: 12,
    items: [
      {
        id: "H1",
        type: "hypothesis",
        summary: "Admin route skips the role check",
        slice: "S1",
        focus: "injection",
        suggestion: { action: "continue", rule: "the last pass found F1" },
      },
      { id: "F1", type: "finding", summary: "Reset runs without a role check" },
    ],
  }),
});

async function open(page: Page, cp: Record<string, unknown>, kind: string) {
  const scans = new AiScansPage(page);
  await scans.signInWithScans({
    scan: waiting(kind),
    checkpoints: [cp],
    role: 2,
  });
  await scans.gotoScan("?tab=live");
  await expect(scans.answerTable).toBeVisible();
  return scans;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Steering a checkpoint with free text", () => {
  test("adds a hypothesis at triage from the slice list and the catalog", async ({
    page,
  }) => {
    const scans = await open(page, triage, "triage");
    const form = page.getByRole("group", { name: "Add a hypothesis" });
    await form.getByRole("combobox", { name: "Slice" }).selectOption("S2");
    await form
      .getByRole("combobox", { name: "Attack focus" })
      .selectOption("xss");
    const reason = form.getByRole("textbox", { name: "Reason" });
    await reason.fill("The search page echoes the name back");
    // Enter in the reason field neither adds nor applies.
    await reason.press("Enter");
    expect(scans.answers).toHaveLength(0);
    await form.getByRole("button", { name: "Add hypothesis" }).click();

    const added = page.getByRole("list", { name: "Added hypotheses" });
    await expect(added).toContainText(
      "xss in User search: The search page echoes the name back",
    );
    await expect(reason).toHaveValue("");
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "Apply 2 decisions" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "triage",
      add: [
        {
          sliceId: "S2",
          attackFocus: "xss",
          reason: "The search page echoes the name back",
        },
      ],
      marks: { "add:0": "typed" },
    });
  });

  test("an added hypothesis can be taken back before applying", async ({
    page,
  }) => {
    const scans = await open(page, triage, "triage");
    const form = page.getByRole("group", { name: "Add a hypothesis" });
    await form
      .getByRole("combobox", { name: "Attack focus" })
      .selectOption("injection");
    await form.getByRole("textbox", { name: "Reason" }).fill("SQL");
    await form.getByRole("button", { name: "Add hypothesis" }).click();
    await page
      .getByRole("list", { name: "Added hypotheses" })
      .getByRole("button", { name: "Remove" })
      .click();
    await page.getByRole("button", { name: "Apply 1 decision" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).not.toHaveProperty("add");
  });

  test("redirects an iteration only once a focus and reason are given", async ({
    page,
  }) => {
    const scans = await open(page, iteration, "iteration");
    await scans.answerTable
      .getByRole("combobox", { name: "Decision for H1" })
      .selectOption("redirect");
    const form = page.getByRole("group", { name: "Redirect H1" });
    const apply = page.getByRole("button", { name: "Apply 1 decision" });
    await expect(apply).toBeDisabled();
    await expect(page.getByText("Pick an attack focus")).toBeVisible();

    await form.getByRole("combobox", { name: "Slice" }).selectOption("S2");
    await form
      .getByRole("combobox", { name: "Attack focus" })
      .selectOption("xss");
    await form
      .getByRole("textbox", { name: "Reason" })
      .fill("The reset page reflects the token");
    await expectNoAxeViolations(page);
    await apply.click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "iteration",
      action: "redirect",
      redirect: {
        sliceId: "S2",
        attackFocus: "xss",
        reason: "The reset page reflects the token",
      },
      marks: { H1: "typed", redirect: "typed" },
    });
  });

  test("leaves a guidance note on any item", async ({ page }) => {
    const scans = await open(page, iteration, "iteration");
    await scans.answerTable
      .getByRole("button", { name: "Add a note on F1" })
      .click();
    const note = scans.answerTable.getByRole("textbox", {
      name: "Guidance note on F1",
    });
    await note.fill("The token is also logged");
    await note.press("Enter");
    expect(scans.answers).toHaveLength(0);

    await page.getByRole("button", { name: "Apply 2 decisions" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "iteration",
      action: "continue",
      guidance: [
        {
          target: { kind: "finding", id: "F1" },
          text: "The token is also logged",
        },
      ],
      marks: { H1: "suggested", "guidance:0": "typed" },
    });
  });
});
