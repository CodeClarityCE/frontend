import { expect, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScanDetail,
  AiScansPage,
  checkpoint,
} from "./pages/ai-scans.page.mjs";

const finding = (
  id: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  type: "finding",
  summary: `Summary of ${id}`,
  focus: "injection",
  severity: "medium",
  confidence: "high",
  verdict: "confirmed",
  location: "src/db/orders.ts:12",
  suggestion: { action: "accept", rule: "verifier confirmed, citations clean" },
  why: {
    explanation: `Explanation of ${id}.`,
    verdict: `Confirmed: reason for ${id}.`,
  },
  ...overrides,
});

// F3 has a quote that did not match, so the service suggests nothing for it.
const items = [
  finding("F1", {
    verdict: "refuted",
    suggestion: { action: "reject", rule: "verifier refuted" },
    why: { explanation: "Explanation of F1.", verdict: "Refuted: no path." },
  }),
  finding("F2", { also: ["F4", "F5"] }),
  finding("F3", {
    severity: "high",
    suggestion: undefined,
    why: {
      explanation: "The q parameter reaches a raw query.",
      verdict: "Confirmed: q is joined into the SQL text.",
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
      citationFlags: [{ citation: 0, flag: "quote-mismatch", detail: "" }],
    },
  }),
];

async function open(
  page: Page,
  options: { role?: number; items?: Record<string, unknown>[] } = {},
) {
  const scans = new AiScansPage(page);
  await scans.signInWithScans({
    scan: aiScanDetail({
      status: "waiting_for_user",
      stage: "checkpoint:findings",
      ended_on: null,
      progress: { elapsedMs: 600_000, driverMs: 30_000, hypothesesLeft: 0 },
    }),
    checkpoints: [
      checkpoint({
        id: "cp-3",
        seq: 3,
        kind: "findings",
        status: "waiting",
        decision: null,
        answered_by: null,
        answered_on: null,
        view: {
          ...(checkpoint()["view"] as object),
          seq: 3,
          kind: "findings",
          items: options.items ?? items,
        },
      }),
    ],
    role: options.role ?? 2,
  });
  await scans.gotoScan("?tab=live");
  const region = page.getByRole("region", { name: "Waiting for an answer" });
  await expect(region).toContainText("Summary of F1");
  const review = (id: string, label: string) =>
    region
      .getByLabel(`Review of ${id}`)
      .getByRole("button", { name: label, exact: true });
  return { scans, region, review };
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("AI scan findings checkpoint", () => {
  test("groups findings by verdict, with the verifier's reason and the suggestion chosen", async ({
    page,
  }) => {
    const { region, review } = await open(page);
    await expect(region).toContainText(
      "3 findings: 2 confirmed by the verifier, 1 refuted.",
    );
    const confirmed = region
      .getByRole("list", { name: "Confirmed by the verifier" })
      .getByRole("listitem");
    await expect(confirmed).toHaveCount(2);
    await expect(confirmed.nth(0)).toContainText(
      "Verifier: q is joined into the SQL text.",
    );
    await expect(confirmed.nth(0)).toContainText(
      "One quote does not match its cited lines",
    );
    await expect(confirmed.nth(1)).toContainText("reported 3 times");
    await expect(
      region.getByRole("list", { name: "Refuted by the verifier" }),
    ).toContainText("Verifier: no path.");
    await expect(region).not.toContainText("Not verified");

    await expect(review("F1", "False positive")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(review("F2", "Confirmed")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(review("F3", "Decide later")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expectNoAxeViolations(page);
  });

  test("saves the reviews, marking a changed one typed", async ({ page }) => {
    const { scans, review } = await open(page);
    await expect(
      page.getByRole("button", { name: "Save 2 reviews and finish" }),
    ).toBeVisible();
    await review("F3", "Confirmed").click();
    // A second click on the chosen review keeps it.
    await review("F3", "Confirmed").click();
    await expect(review("F3", "Confirmed")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page
      .getByRole("button", { name: "Save 3 reviews and finish" })
      .click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]).toMatchObject({
      decision: {
        kind: "findings",
        accepted: ["F2", "F3"],
        rejected: ["F1"],
        marks: { F1: "suggested", F2: "suggested", F3: "typed" },
      },
      why_count: 0,
    });
  });

  test("can finish without reviewing, also with Enter", async ({ page }) => {
    const { scans, region } = await open(page, {
      items: [
        finding("F1", { verdict: "", suggestion: undefined, why: undefined }),
      ],
    });
    await expect(region).toContainText("1 finding: 1 not verified.");
    await expect(
      page.getByRole("button", { name: "Finish without reviewing" }),
    ).toBeVisible();
    await region.getByText(/^1 finding: 1 not verified/).click();
    await page.keyboard.press("Enter");
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "findings",
      marks: {},
    });
  });

  test("a finding opens to its explanation, then to the code", async ({
    page,
  }) => {
    const { scans, region } = await open(page);
    await region.getByRole("button", { name: "Summary of F3" }).click();
    await expect(region).toContainText("The q parameter reaches a raw query.");
    await expect(region).toContainText(
      "Attack type injection, confidence high",
    );
    // No probe runs after this checkpoint, so there is no note to leave.
    await expect(region.getByRole("textbox")).toHaveCount(0);
    await expectNoAxeViolations(page);

    await region.getByRole("button", { name: "See the code of F3" }).click();
    const sheet = page.getByRole("dialog", { name: "F3" });
    await expect(
      sheet.getByRole("list", { name: "Source to sink" }),
    ).toContainText("src/routes/orders.ts:30 req.query.q is read");
    await expect(sheet).toContainText("return db.query(sql + q);");
    await expect(sheet).toContainText(
      "This quote does not match the cited lines",
    );
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");

    await page
      .getByRole("button", { name: "Save 2 reviews and finish" })
      .click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["why_count"]).toBe(2);
  });

  test("a USER reads the findings but cannot review them here", async ({
    page,
  }) => {
    const { region } = await open(page, { role: 3 });
    await expect(region).toContainText("Verifier: no path.");
    await expect(region.getByLabel(/^Review of/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /finish/i })).toHaveCount(0);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { region, review } = await open(page);
    const later = review("F3", "Decide later");
    await later.evaluate((b) => b.scrollIntoView({ block: "center" }));
    await expect(later).toBeInViewport({ ratio: 1 });
    // The choices stay inside their card.
    const card = (await region
      .getByRole("list", { name: "Confirmed by the verifier" })
      .boundingBox())!;
    const box = (await later.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
