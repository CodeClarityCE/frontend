import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { ProjectPage } from "./pages/project.page.mjs";
import {
  availableUpdate,
  sampleGroupUpdates,
  updateProject,
  updateWorkspace,
} from "./pages/updates.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Project page", () => {
  test("shows the project's own available updates", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");

    await expect(project.heading).toHaveText("web-frontend");
    const rows = project.updates.rows();
    await expect(rows.getByRole("heading", { level: 3 })).toHaveText([
      "lodash",
    ]);
    await expect(project.updates.row("lodash")).toContainText("1 project");
    expect(project.updates.requests).toEqual([
      "?tab=eligible&project_id=proj-2",
    ]);
    await expectNoAxeViolations(page);
  });

  test("a line under the updates counts and lists the project's too new updates", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-1");

    await expect(project.updates.tooNewLine).toHaveText(
      "1 more update becomes eligible by Dec 2",
    );
    await project.updates.tooNewLine.click();
    await expect(
      project.updates
        .rows(project.updates.tooNewList)
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["typescript"]);
    expect(project.updates.requests).toEqual([
      "?tab=eligible&project_id=proj-1",
      "?tab=too_new&project_id=proj-1",
    ]);
    await expectNoAxeViolations(page);
  });

  test("groups the project's updates into the same impact sections", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-1");

    await expect(project.updates.sectionHeadings()).toHaveText([
      "High 1",
      "Low 1",
    ]);
    await expect(
      project.updates
        .sectionRows("High impact updates")
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["express"]);
    await expect(
      project.updates
        .sectionRows("Low impact updates")
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["lodash"]);
    await expectNoAxeViolations(page);
  });

  test("each row shows the impact and fixes the API rates for this project alone", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn({
      projectRows: {
        "proj-2": [
          availableUpdate(
            "lodash",
            "4.17.21",
            [
              updateProject("proj-2", "web-frontend", [
                updateWorkspace(".", "manifest", "npm install lodash@^4.17.21"),
              ]),
            ],
            {
              impact: "high",
              impact_reasons: ["vulnerable_target"],
              resolved_vulnerability_count: 1,
              resolved_vulnerability_id: "CVE-2021-23337",
            },
          ),
        ],
      },
    });
    await project.goto("proj-2");

    const lodash = project.updates.row("lodash");
    await expect(lodash.getByText("High impact")).toBeVisible();
    await expect(
      lodash.getByRole("link", { name: "Fixes 1 vulnerability" }),
    ).toBeVisible();
  });

  test("links to the Updates page filtered to the project", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-3");
    await expect(project.updates.rows()).toHaveCount(1);

    await project.section
      .getByRole("link", { name: "Open in Updates" })
      .click();

    await expect(page).toHaveURL(/\/updates\?project=proj-3$/);
    await expect(project.updates.projectFilter).toHaveValue("proj-3");
    await expect(project.updates.rows()).toHaveCount(1);
  });

  test("the projects list links to each project's page", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.updates.shell.goto("/projects");

    await page.getByRole("link", { name: "shop", exact: true }).click();

    await expect(page).toHaveURL(/\/project\/proj-3$/);
    await expect(project.heading).toHaveText("shop");
  });

  test("an admin opens the project settings from the page", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-1");

    await page.getByRole("button", { name: "Settings" }).click();

    await expect(
      page.getByRole("dialog", { name: "Settings for api-gateway" }),
    ).toBeVisible();
  });

  test("says when the project has nothing to update", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn({ projectRows: { "proj-1": [] } });
    await project.goto("proj-1");

    await expect(project.section.getByText("No updates to take")).toBeVisible();
  });

  test("offers a retry when the updates cannot be loaded", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn({ fail: true });
    await project.goto("proj-1");

    await expect(
      project.section.getByText("The available updates could not be loaded."),
    ).toBeVisible();
    await expect(
      project.section.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
  });

  test("says when the project cannot be loaded", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("unknown");

    await expect(
      page.getByText("The project could not be loaded."),
    ).toBeVisible();
  });
});

// The project page's list is the Updates page's list; these repeat that page's row checks here.
test.describe("Project page updates list", () => {
  test("expanding a row shows the project's workspaces and copies a command", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");
    const lodash = project.updates.row("lodash");
    const toggle = lodash.getByRole("button", {
      name: "Projects and commands",
    });

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const web = lodash.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "web-frontend" }),
    });
    await expect(web).toContainText("Manifest change");
    await expect(web).toContainText("packages/ui");
    await expect(
      lodash.getByRole("heading", { name: "api-gateway" }),
    ).toHaveCount(0);

    await lodash
      .getByRole("button", {
        name: "Copy lodash in web-frontend packages/ui command",
      })
      .click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "npm update lodash --workspace packages/ui",
    );
    await expectNoAxeViolations(page);
  });

  test("shows each row's impact level with its reasons, changelog and the vulnerabilities it fixes", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-1");

    const express = project.updates.row("express");
    await expect(express.getByText("High impact")).toBeVisible();
    await expect(
      express.getByRole("list", { name: "Impact reasons" }),
    ).toHaveText(["Prod major jump", "Licence change"].join(""));
    await expect(
      express.getByRole("link", { name: "express changelog" }),
    ).toHaveAttribute("href", "https://expressjs.com");

    const lodash = project.updates.row("lodash");
    await expect(lodash.getByText("Low impact")).toBeVisible();
    await expect(
      lodash.getByRole("link", { name: "Fixes 2 vulnerabilities" }),
    ).toHaveAttribute("href", "/org/org-123/vulnerabilities/CVE-2021-23337");
    await expectNoAxeViolations(page);
  });

  test("shows done counts, the new badge and stale projects", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn({
      projectRows: {
        "proj-1": [
          availableUpdate(
            "lodash",
            "4.17.21",
            [
              updateProject(
                "proj-1",
                "api-gateway",
                [updateWorkspace(".", "lockfile", "npm update lodash")],
                { stale: true },
              ),
            ],
            { is_new: true, done_count: 2, total_count: 3 },
          ),
        ],
      },
    });
    await project.goto("proj-1");

    const lodash = project.updates.row("lodash");
    await expect(lodash).toContainText("2 of 3 projects done");
    await expect(lodash.getByText("New", { exact: true })).toBeVisible();
    await expect(lodash).toContainText("1 stale project");
  });

  test("the hold dialog places a hold on a row's update and reloads the list", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");
    await expect(project.updates.rows()).toHaveCount(1);

    await project.updates
      .row("lodash")
      .getByRole("button", { name: "Hold lodash 4.17.21" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Hold lodash 4.17.21" });
    await expect(dialog.getByLabel("Where")).toHaveValue("proj-2");
    await dialog.getByLabel("Reason").fill("Breaks the date helpers");
    await dialog.getByRole("button", { name: "Place hold" }).click();

    await expect(dialog).toBeHidden();
    expect(project.updates.placed).toEqual([
      {
        package: "lodash",
        ecosystem: "npm",
        held_version: "4.17.21",
        project_id: "proj-2",
        bound_kind: "version",
        reason: "Breaks the date helpers",
      },
    ]);
    await expect
      .poll(() => project.updates.requests)
      .toEqual([
        "?tab=eligible&project_id=proj-2",
        "?tab=eligible&project_id=proj-2",
      ]);
  });

  test("a group row lists each member and holds the whole group", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn({ rows: sampleGroupUpdates });
    await project.goto("proj-2");

    const row = project.updates.row("Linting");
    await expect(row.getByText("Update group", { exact: true })).toBeVisible();
    await expect(
      row.getByRole("list", { name: "Members" }).getByRole("listitem"),
    ).toHaveText([
      "eslint 8.50.0 to 8.57.0",
      "eslint-plugin-react 7.30.0 to 7.33.0",
    ]);
    await expect(
      row.getByRole("button", { name: "Hold Linting same major" }),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

describeOnAPhone("On a phone", () => {
  test("the project page does not scroll sideways", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");
    await expect(project.updates.rows()).toHaveCount(1);

    await expectPageSweep(page);
  });

  test("the project's updates list does not scroll sideways when expanded", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");

    await project.updates
      .row("lodash")
      .getByRole("button", { name: "Projects and commands" })
      .click();

    await expectPageSweep(page);
  });
});
