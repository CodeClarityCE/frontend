import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { ProjectPage } from "./pages/project.page.mjs";
import {
  availableUpdate,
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

describeOnAPhone("On a phone", () => {
  test("the project page does not scroll sideways", async ({ page }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");
    await expect(project.updates.rows()).toHaveCount(1);

    await expectPageSweep(page);
  });
});
