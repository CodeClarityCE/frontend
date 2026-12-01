import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import {
  ORG,
  OrgSettingsPage,
  sampleSuggestions,
} from "./pages/org-settings.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

const GROUPS = `/org/${ORG}/updates/groups`;

test.describe("Update group suggestions", () => {
  test("accepts a suggestion as a group", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({ suggestions: sampleSuggestions });
    await orgs.gotoOverview();

    const suggestions = page.getByRole("list", { name: "Suggested groups" });
    const babel = suggestions.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "@babel" }),
    });
    await expect(
      babel.getByRole("list", { name: "Packages" }).getByRole("listitem"),
    ).toHaveText(["@babel/cli", "@babel/core", "@babel/preset-env"]);
    await expect(babel).toContainText("Shared npm scope");
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "Accept @babel" }).click();

    await expect(page.getByText("Update group @babel saved")).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Update groups" })
        .getByRole("heading", { name: "@babel" }),
    ).toBeVisible();
    await expect(
      suggestions.getByRole("heading", { name: "@babel" }),
    ).toHaveCount(0);
    expect(orgs.groupWrites).toEqual([
      {
        request: `POST ${GROUPS}`,
        body: { name: "@babel", patterns: ["@babel/*"] },
      },
    ]);
  });

  test("edits a suggestion before accepting it", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({ suggestions: sampleSuggestions });
    await orgs.gotoOverview();

    await page.getByRole("button", { name: "Edit @nestjs" }).click();
    const dialog = page.getByRole("dialog", { name: "New update group" });
    await expect(dialog.getByLabel("Name")).toHaveValue("@nestjs");
    await expect(dialog.getByLabel("Package patterns")).toHaveValue(
      "@nestjs/*",
    );
    await dialog.getByLabel("Name").fill("NestJS");
    await dialog
      .getByLabel("Package patterns")
      .fill("@nestjs/core\n@nestjs/common");
    await dialog.getByRole("button", { name: "Save group" }).click();

    await expect(dialog).toBeHidden();
    await expect(
      page
        .getByRole("list", { name: "Update groups" })
        .getByRole("heading", { name: "NestJS" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Suggested groups" })
        .getByRole("heading", { name: "@nestjs" }),
    ).toHaveCount(0);
    expect(orgs.groupWrites).toEqual([
      {
        request: `POST ${GROUPS}`,
        body: { name: "NestJS", patterns: ["@nestjs/core", "@nestjs/common"] },
      },
    ]);
  });

  test("dismisses a suggestion", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({ suggestions: sampleSuggestions });
    await orgs.gotoOverview();

    await page.getByRole("button", { name: "Dismiss @babel" }).click();

    await expect(page.getByText("Suggestion @babel dismissed")).toBeVisible();
    const suggestions = page.getByRole("list", { name: "Suggested groups" });
    await expect(suggestions.getByRole("heading")).toHaveText(["@nestjs"]);
    expect(orgs.groupWrites).toEqual([
      {
        request: `POST ${GROUPS}/suggestions/dismissals`,
        body: { key: "scope:@babel" },
      },
    ]);

    await page.getByRole("button", { name: "Dismiss @nestjs" }).click();
    await expect(
      page.getByRole("list", { name: "Suggested groups" }),
    ).toHaveCount(0);
  });
});
