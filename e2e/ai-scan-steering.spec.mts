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
    pass: 1,
    passMax: 12,
    items: [
      {
        id: "H1",
        type: "hypothesis",
        summary: "Admin route skips the role check",
        slice: "S1",
        focus: "injection",
        severity: "high",
        why: { explanation: "The reset route is mounted before the guard" },
        suggestion: { action: "continue", rule: "next in line" },
      },
      {
        id: "H2",
        type: "hypothesis",
        summary: "Login has no rate limit",
        slice: "S2",
        focus: "authentication",
      },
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
  await expect(
    page.getByRole("region", { name: "Waiting for an answer" }),
  ).toBeVisible();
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

  test("asks about one hypothesis, with its reasoning open and the queue folded", async ({
    page,
  }) => {
    const scans = await open(page, iteration, "iteration");
    await expect(
      page.getByText("Should the scan investigate H1?"),
    ).toBeVisible();
    await expect(
      page.getByText("The reset route is mounted before the guard"),
    ).toBeVisible();
    await expect(page.getByText("Login has no rate limit")).toBeHidden();
    await expect(
      page.getByRole("radio", { name: "Investigate it" }),
    ).toBeChecked();
    await expectNoAxeViolations(page);

    await page.getByRole("radio", { name: "Skip it", exact: true }).click();
    await page.getByRole("button", { name: "Skip H1" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "iteration",
      action: "stop",
      marks: { H1: "typed" },
    });
  });

  test("Enter investigates the hypothesis as suggested", async ({ page }) => {
    const scans = await open(page, iteration, "iteration");
    await expect(
      page.getByRole("button", { name: "Investigate H1" }),
    ).toBeEnabled();
    await page.keyboard.press("Enter");
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]).toMatchObject({
      decision: {
        kind: "iteration",
        action: "continue",
        marks: { H1: "suggested" },
      },
      why_count: 0,
    });
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, iteration, "iteration");
    // The choices come before the reasoning, however long it is.
    const choices = await page.getByRole("radiogroup").boundingBox();
    const why = await page.getByText("The reset route").boundingBox();
    expect(choices!.y).toBeLessThan(why!.y);
    await page.getByRole("button", { name: "Up next (1)" }).click();
    await expect(page.getByText("Login has no rate limit")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("redirects an iteration only once a focus and reason are given", async ({
    page,
  }) => {
    const scans = await open(page, iteration, "iteration");
    await page
      .getByRole("radio", { name: "Investigate something else instead" })
      .click();
    const form = page.getByRole("group", { name: "Instead of H1" });
    const apply = page.getByRole("button", {
      name: "Investigate this instead",
    });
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
    await page.getByRole("button", { name: "Up next (1)" }).click();
    await page.getByRole("button", { name: "Login has no rate limit" }).click();
    const note = page.getByRole("textbox", { name: "Note for the scan on H2" });
    await note.fill("The token is also logged");
    await note.press("Enter");
    expect(scans.answers).toHaveLength(0);

    await page.getByRole("button", { name: "Investigate H1" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "iteration",
      action: "continue",
      guidance: [
        {
          target: { kind: "hypothesis", id: "H2" },
          text: "The token is also logged",
        },
      ],
      marks: { H1: "suggested", "guidance:0": "typed" },
    });
  });
});
