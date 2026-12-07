import { expect, type Locator, type Page, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  aiScanDetail,
  AiScansPage,
  checkpoint,
} from "./pages/ai-scans.page.mjs";

const hypothesis = (
  id: string,
  summary: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  type: "hypothesis",
  summary,
  slice: "S1",
  focus: "broken-access-control",
  severity: "medium",
  confidence: "medium",
  ...extra,
});
const accept = { action: "accept", rule: "best on its slice: likelihood 0.6" };

const triage = checkpoint({
  id: "cp-2",
  status: "waiting",
  decision: null,
  answered_by: null,
  answered_on: null,
  view: {
    ...(checkpoint()["view"] as object),
    slices: [
      { id: "S1", title: "Analyzers" },
      { id: "S2", title: "Sign-in" },
    ],
    items: [
      hypothesis("H1", "Login has no rate limit", {
        slice: "S2",
        suggestion: accept,
      }),
      hypothesis("H2", "An admin can rewrite another organization's analyzer", {
        severity: "high",
        confidence: "high",
        suggestion: accept,
        why: {
          explanation:
            "update() in src/base_modules/analyzers/analyzers.service.ts:155 never checks the owner.",
        },
      }),
      hypothesis("H3", "An admin can delete a global analyzer"),
      hypothesis("H4", "Password guessing is not limited", {
        slice: "S2",
        severity: "low",
        overlap: ["~ H1"],
        suggestion: {
          action: "reject",
          rule: "looks like the same issue as H1",
        },
      }),
    ],
  },
});

async function open(
  page: Page,
  role = 2,
): Promise<{ scans: AiScansPage; group: (name: string) => Locator }> {
  const scans = new AiScansPage(page);
  await scans.signInWithScans({
    scan: aiScanDetail({
      status: "waiting_for_user",
      stage: "checkpoint:triage",
      ended_on: null,
      progress: { elapsedMs: 600_000, hypothesesCap: 2, hypothesesFound: 4 },
    }),
    checkpoints: [triage],
    role,
  });
  await scans.gotoScan("?tab=live");
  const group = (name: string): Locator =>
    page.getByRole("region", { name: new RegExp(`^${name}`) });
  await expect(group("Will be investigated")).toBeVisible();
  return { scans, group };
}

test.describe("Picking hypotheses at triage", () => {
  test("shows what will be investigated first and sends exactly that", async ({
    page,
  }) => {
    const { scans, group } = await open(page);
    const picked = group("Will be investigated").getByRole("listitem");
    await expect(picked).toHaveCount(2);
    await expect(picked.nth(0)).toContainText("High");
    await expect(picked.nth(0)).toContainText("Analyzers");
    await expect(picked.nth(1)).toContainText("Login has no rate limit");
    await expect(group("Not picked").getByRole("listitem")).toHaveCount(0);
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "Investigate these 2" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "triage",
      accept: ["H1", "H2"],
      reject: ["H4"],
      exact: true,
      marks: { H1: "suggested", H2: "suggested", H4: "suggested" },
    });
  });

  test("moves a hypothesis between the groups as it is skipped or picked", async ({
    page,
  }) => {
    const { scans, group } = await open(page);
    await page.getByRole("button", { name: "Skip H1" }).click();
    await expect(
      page.getByRole("button", { name: "Investigate this one" }),
    ).toBeVisible();
    // Focus stays in the list, so a second Enter does not apply the answer.
    await page.keyboard.press("Enter");
    expect(scans.answers).toHaveLength(0);
    await page
      .getByRole("button", { name: /^Will be investigated \(1\)/ })
      .click();

    await page.getByRole("button", { name: "Not picked (2)" }).click();
    await page.getByRole("button", { name: "Investigate H3" }).click();
    await page.getByRole("button", { name: "Suggested to skip (1)" }).click();
    await expect(group("Suggested to skip")).toContainText(
      "looks like the same issue as H1",
    );
    await page.getByRole("button", { name: "Investigate H4" }).click();
    await expect(
      page.getByText("More than the usual 2, so the scan takes longer"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Investigate these 3" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["decision"]).toEqual({
      kind: "triage",
      accept: ["H2", "H3", "H4"],
      reject: ["H1"],
      exact: true,
      marks: { H1: "typed", H2: "suggested", H3: "typed", H4: "typed" },
    });
  });

  test("a row opens to its reasoning, similar hypotheses and a note", async ({
    page,
  }) => {
    const { scans, group } = await open(page);
    await page
      .getByRole("button", { name: /rewrite another organization/ })
      .click();
    await expect(group("Will be investigated")).toContainText(
      "never checks the owner",
    );
    await page
      .getByRole("textbox", { name: "Note for the scan on H2" })
      .fill("Check global analyzers too");

    await page.getByRole("button", { name: "Suggested to skip (1)" }).click();
    await page.getByRole("button", { name: /Password guessing/ }).click();
    await expect(group("Suggested to skip")).toContainText(
      /Looks similar to\s*H1\s*Login has no rate limit/,
    );
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "Investigate these 2" }).click();
    await expect.poll(() => scans.answers.length).toBe(1);
    expect(scans.answers[0]!["why_count"]).toBe(2);
    expect(scans.answers[0]!["decision"]).toMatchObject({
      guidance: [
        {
          target: { kind: "hypothesis", id: "H2" },
          text: "Check global analyzers too",
        },
      ],
    });
  });

  test("a filter opens every group and leaves the picks alone", async ({
    page,
  }) => {
    const { group } = await open(page);
    await page.getByRole("searchbox", { name: "Search" }).fill("analyzer");
    await expect(
      page.getByRole("button", { name: "Will be investigated (1 of 2)" }),
    ).toBeVisible();
    await expect(group("Not picked").getByRole("listitem")).toHaveCount(1);
    await page
      .getByRole("combobox", { name: "Severity (estimated)" })
      .selectOption("high");
    await expect(group("Not picked")).toContainText("No match in this group.");
    await expect(
      page.getByRole("button", { name: "Investigate these 2" }),
    ).toBeVisible();
  });

  test("a USER reads the groups but cannot change them", async ({ page }) => {
    await open(page, 3);
    await expect(
      page.getByRole("button", { name: /^(Skip|Investigate)/ }),
    ).toHaveCount(0);
  });

  for (const width of [1280, 1024, 390]) {
    test(`fits ${width}px with nothing cut off`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const { group } = await open(page);
      const region = page.getByRole("region", {
        name: "Waiting for an answer",
      });
      await page
        .getByRole("button", { name: /rewrite another organization/ })
        .click();
      const right = (await region.boundingBox())!;
      for (const part of [
        page.getByRole("button", { name: "Skip H2" }),
        page.getByRole("button", { name: /rewrite another organization/ }),
        group("Will be investigated").getByText("never checks the owner"),
      ]) {
        const box = (await part.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(right.x + right.width);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
