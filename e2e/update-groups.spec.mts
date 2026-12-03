import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import {
  ORG,
  organization,
  OrgSettingsPage,
} from "./pages/org-settings.page.mjs";
import {
  sampleGroupHeld,
  sampleGroupUpdates,
  UpdatesPage,
} from "./pages/updates.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

const GROUPS = `/org/${ORG}/updates/groups`;

test.describe("Update groups section", () => {
  test("lists the groups and creates, edits and deletes them", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    const groups = page.getByRole("list", { name: "Update groups" });
    const linting = groups.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "Linting" }),
    });
    await expect(
      linting.getByRole("list", { name: "Patterns" }).getByRole("listitem"),
    ).toHaveText(["eslint*", "@typescript-eslint/*"]);
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "New group" }).click();
    const create = page.getByRole("dialog", { name: "New update group" });
    await create.getByRole("button", { name: "Save group" }).click();
    await expect(create.getByText("A name is required")).toBeVisible();
    await expect(create.getByText("Add at least one pattern")).toBeVisible();
    await create.getByLabel("Name").fill(" Testing ");
    await create.getByLabel("Package patterns").fill("jest*\n @jest/* \n");
    await create.getByRole("button", { name: "Save group" }).click();

    await expect(create).toBeHidden();
    await expect(page.getByText("Update group Testing saved")).toBeVisible();
    await expect(
      groups.getByRole("heading", { name: "Testing" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Edit Linting" }).click();
    const edit = page.getByRole("dialog", { name: "Edit Linting" });
    await expect(edit.getByLabel("Name")).toHaveValue("Linting");
    await expect(edit.getByLabel("Package patterns")).toHaveValue(
      "eslint*\n@typescript-eslint/*",
    );
    await edit.getByLabel("Name").fill("Lint");
    await edit.getByRole("button", { name: "Save group" }).click();
    await expect(edit).toBeHidden();
    await expect(groups.getByRole("heading", { name: "Lint" })).toBeVisible();

    await page.getByRole("button", { name: "Delete Lint" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Delete Lint?" });
    await expect(confirm).toContainText("holds placed on the group");
    await confirm.getByRole("button", { name: "Delete group" }).click();
    await expect(confirm).toBeHidden();
    await expect(groups.getByRole("heading", { name: "Lint" })).toHaveCount(0);

    expect(orgs.groupWrites).toEqual([
      {
        request: `POST ${GROUPS}`,
        body: { name: "Testing", patterns: ["jest*", "@jest/*"] },
      },
      {
        request: `PATCH ${GROUPS}/group-1`,
        body: { name: "Lint", patterns: ["eslint*", "@typescript-eslint/*"] },
      },
      { request: `DELETE ${GROUPS}/group-1`, body: null },
    ]);
  });

  test("shows which package and group a refused save overlaps with", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      refuseGroup: {
        error_code: "UpdateGroupOverlap",
        error_message:
          "The npm package eslint is already in the update group Linting.",
        package_name: "eslint",
        ecosystem: "npm",
        group_name: "Linting",
      },
    });
    await orgs.gotoOverview();

    await page.getByRole("button", { name: "New group" }).click();
    const create = page.getByRole("dialog", { name: "New update group" });
    await create.getByLabel("Name").fill("Everything eslint");
    await create.getByLabel("Package patterns").fill("*eslint*");
    await create.getByRole("button", { name: "Save group" }).click();

    await expect(create.getByRole("alert")).toHaveText(
      "The npm package eslint is already in the update group Linting.",
    );
    await expect(create).toBeVisible();
  });

  test("is not shown to members", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 3 }),
    });
    await orgs.gotoOverview();

    await expect(page.getByRole("link", { name: /^Policies/ })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Update groups" }),
    ).toHaveCount(0);
    expect(orgs.groupWrites).toEqual([]);
  });
});

test.describe("Update group rows", () => {
  test("a group row's sheet gives each member its own compare link and diff command", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows: sampleGroupUpdates });
    await updates.goto();

    await updates.rowButton("Linting").click();
    const sheet = updates.sheet("Linting");
    await expect(
      sheet.getByRole("link", { name: /compare source/i }),
    ).toHaveCount(2);
    await expect(
      sheet.getByRole("link", { name: "eslint Compare source", exact: true }),
    ).toHaveAttribute(
      "href",
      "https://github.com/eslint/eslint/compare/v8.50.0...v8.57.0",
    );
    await expect(
      sheet.getByRole("link", { name: "eslint-plugin-react compare source" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/jsx-eslint/eslint-plugin-react/compare/v7.30.0...v7.33.0",
    );
    await expect(
      sheet
        .getByRole("group", { name: /diff published package/ })
        .locator("code"),
    ).toHaveText([
      "npm diff --diff=eslint@8.50.0 --diff=eslint@8.57.0",
      "npm diff --diff=eslint-plugin-react@7.30.0 --diff=eslint-plugin-react@7.33.0",
    ]);
  });

  test("a group row lists each member and holds the whole group", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows: sampleGroupUpdates });
    await updates.goto();

    const row = updates.row("Linting");
    await expect(
      row.getByRole("list", { name: "Members" }).getByRole("listitem"),
    ).toHaveText([
      "eslint 8.50.0 to 8.57.0",
      "eslint-plugin-react 7.30.0 to 7.33.0",
    ]);
    await updates.rowButton("Linting").click();
    const sheet = updates.sheet("Linting");
    await expect(
      sheet.getByText("Update group", { exact: true }),
    ).toBeVisible();
    // One changes entry per member.
    await expect(
      sheet
        .getByRole("list", { name: "Members' changes" })
        .getByRole("listitem"),
    ).toHaveText([
      /^eslint 8\.50\.0 to 8\.57\.0/,
      /^eslint-plugin-react 7\.30\.0 to 7\.33\.0/,
    ]);
    await expect(
      sheet.getByRole("button", {
        name: "Copy eslint-plugin-react in web-frontend command",
      }),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");

    await row.getByRole("button", { name: "Hold Linting same major" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Hold Linting same major",
    });
    await expect(
      dialog.getByRole("radio", {
        name: "A version after eslint 8.57.0 or eslint-plugin-react 7.33.0 is published",
      }),
    ).toBeChecked();
    await dialog.getByLabel("Reason").fill("The new rules flag generated code");
    await dialog.getByRole("button", { name: "Place hold" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Linting same major is on hold")).toBeVisible();
    expect(updates.placed).toEqual([
      {
        update_group_id: "group-1",
        held_versions: [
          { package: "eslint", ecosystem: "npm", version: "8.57.0" },
          {
            package: "eslint-plugin-react",
            ecosystem: "npm",
            version: "7.33.0",
          },
        ],
        project_id: "proj-2",
        bound_kind: "version",
        reason: "The new rules flag generated code",
      },
    ]);
  });

  test("the held view names a group hold's member versions and lifts it", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ held: sampleGroupHeld });
    await updates.goto("/updates?view=held");

    await expect(updates.heldRows()).toHaveCount(1);
    await expect(updates.heldRows()).toContainText(
      "In every project. Until a version after eslint 8.57.0 or eslint-plugin-react 7.33.0 is published.",
    );

    await page
      .getByRole("button", { name: "Lift hold on Linting same major" })
      .click();
    await expect(page.getByText("The hold on Linting is lifted")).toBeVisible();
    expect(updates.lifted).toEqual(["hold-group"]);
  });
});

describeOnAPhone("On a phone", () => {
  test("the groups section does not scroll sideways", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();
    await expect(
      page.getByRole("list", { name: "Update groups" }),
    ).toBeVisible();
    await expectPageSweep(page);
  });

  test("a group row does not scroll sideways", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows: sampleGroupUpdates });
    await updates.goto();
    await expect(updates.row("Linting")).toBeVisible();
    await expectPageSweep(page);
  });
});
