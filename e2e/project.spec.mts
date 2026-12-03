import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

import cycloneDxContract from "./contracts/vex-cyclonedx.json" with { type: "json" };
import vexContract from "./contracts/vex-openvex.json" with { type: "json" };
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
  test("the export menu downloads the current analysis's OpenVEX document", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    const requests: string[] = [];
    await page.route(
      "**/api/org/org-123/projects/proj-2/vex?**",
      async (route) => {
        requests.push(new URL(route.request().url()).search);
        await route.fulfill({ json: vexContract.response });
      },
    );
    await project.goto("proj-2");
    await expect(project.heading).toHaveText("web-frontend");

    await page.getByRole("button", { name: "Export" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /OpenVEX/ }).click();
    const file = await download;

    expect(requests).toEqual(["?format=openvex"]);
    expect(file.suggestedFilename()).toBe("web-frontend.openvex.json");
    expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual(
      vexContract.response,
    );
  });

  test("the export menu downloads the current analysis's CycloneDX VEX", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    const requests: string[] = [];
    await page.route(
      "**/api/org/org-123/projects/proj-2/vex?**",
      async (route) => {
        requests.push(new URL(route.request().url()).search);
        await route.fulfill({ json: cycloneDxContract.response });
      },
    );
    await project.goto("proj-2");
    await expect(project.heading).toHaveText("web-frontend");

    await page.getByRole("button", { name: "Export" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /CycloneDX/ }).click();
    const file = await download;

    expect(requests).toEqual(["?format=cyclonedx"]);
    expect(file.suggestedFilename()).toBe("web-frontend.cyclonedx.json");
    expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual(
      cycloneDxContract.response,
    );
  });

  test("the export menu says when the project has no analysis to state", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await page.route("**/api/org/org-123/projects/proj-2/vex?**", (route) =>
      route.fulfill({
        status: 409,
        json: {
          status_code: 409,
          status: "failure",
          error_code: "VexAnalysisNotAvailable",
          error_message:
            "The project has no analysis with stored vulnerability results to state.",
        },
      }),
    );
    await project.goto("proj-2");

    await page.getByRole("button", { name: "Export" }).click();
    await page.getByRole("menuitem", { name: /OpenVEX/ }).click();

    await expect(
      page.getByText(
        "No analysis with vulnerability results yet. Run one, then export the VEX.",
      ),
    ).toBeVisible();
  });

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

test.describe("Project page update sheet", () => {
  test("a link with an update's key opens its sheet, and next moves on within the project", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto(
      `proj-1?update=${encodeURIComponent("package:npm:express:latest:5.1.0")}`,
    );

    await expect(project.updates.sheet("express")).toBeVisible();
    await page.keyboard.press("j");
    await expect(project.updates.sheet("lodash")).toBeVisible();
    await expect
      .poll(() => project.updates.query("update"))
      .toBe("package:npm:lodash:same_major:4.17.21");
    await expect(page).toHaveURL(/\/project\/proj-1\?/);
    // The page is not opened afresh: the project and its list load once.
    expect(project.updates.requests).toEqual([
      "?tab=eligible&project_id=proj-1",
    ]);

    await page.keyboard.press("Escape");
    await expect.poll(() => project.updates.query("update")).toBeNull();
    await expect(project.updates.rowButton("lodash")).toBeFocused();
  });
});

// The project page's list is the Updates page's list; these repeat that page's row checks here.
test.describe("Project page updates list", () => {
  test("a row shows only what is needed to decide, and its sheet the project's workspaces and commands", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");
    await expect(project.updates.row("lodash")).toHaveText(
      "lodash4.17.15, 4.17.19 to 4.17.21Low impact1 projectFixes 2 vulnerabilities Hold",
    );

    await project.updates.row("lodash").getByText("1 project").click();
    const lodash = project.updates.sheet("lodash");
    await expect(lodash.getByRole("heading", { level: 3 })).toHaveText([
      "Changes",
      "Impact",
      "Details",
      "Projects and commands",
    ]);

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

    await expect(
      project.updates.row("express").getByText("High impact"),
    ).toBeVisible();
    await project.updates.rowButton("express").click();
    const express = project.updates.sheet("express");
    await expect(
      express.getByRole("list", { name: "Impact reasons" }),
    ).toHaveText(["Prod major jump", "Licence change"].join(""));
    await expect(
      express.getByRole("link", { name: "express changelog" }),
    ).toHaveAttribute("href", "https://expressjs.com");
    await page.keyboard.press("Escape");
    await expect(project.updates.rowButton("express")).toBeFocused();

    const lodash = project.updates.row("lodash");
    await expect(lodash.getByText("Low impact")).toBeVisible();
    await expect(
      lodash.getByRole("link", { name: "Fixes 2 vulnerabilities" }),
    ).toHaveAttribute("href", "/org/org-123/vulnerabilities/CVE-2021-23337");
    await expectNoAxeViolations(page);
  });

  test("shows the new dot, done counts and stale projects", async ({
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

    await expect(
      project.updates
        .row("lodash")
        .getByRole("img", { name: "New since your last visit" }),
    ).toBeVisible();
    await project.updates.rowButton("lodash").click();
    const lodash = project.updates.sheet("lodash");
    await expect(lodash).toContainText("2 of 3 projects done");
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

    await project.updates.rowButton("Linting").click();
    await expect(
      project.updates
        .sheet("Linting")
        .getByText("Update group", { exact: true }),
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

  test("the project's updates list does not scroll sideways when expanded", async ({
    page,
  }) => {
    const project = new ProjectPage(page);
    await project.signIn();
    await project.goto("proj-2");

    await project.updates.rowButton("lodash").click();

    await expect(
      project.updates
        .row("lodash")
        .getByRole("heading", { name: "web-frontend" }),
    ).toBeVisible();
    await expectPageSweep(page);
  });
});
