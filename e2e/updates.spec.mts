import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import {
  availableUpdate,
  sampleUpdates,
  updateProject,
  UpdatesPage,
  updateWorkspace,
} from "./pages/updates.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Updates list", () => {
  test("lists each eligible update with its target, versions and projects", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await expect(updates.heading).toHaveText("Dependency updates");
    await expect(updates.rows()).toHaveCount(3);
    // Held updates have their own view, so the page has no tabs.
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expect(updates.rows().getByRole("heading", { level: 3 })).toHaveText([
      "express",
      "monolog/monolog",
      "lodash",
    ]);

    const lodash = updates.row("lodash");
    await expect(lodash).toContainText("4.17.15, 4.17.19 to 4.17.21");
    await expect(lodash).toContainText("Same major");
    await expect(lodash).toContainText("2 projects");
    const express = updates.row("express");
    await expect(express).toContainText("4.18.0 to 5.1.0");
    await expect(express).toContainText("Latest");
    await expect(express).toContainText("Major");
    await expect(updates.row("monolog/monolog")).toContainText("Packagist");
    expect(updates.requests).toEqual(["?tab=eligible"]);

    await expectNoAxeViolations(page);
  });

  test("groups eligible updates into High, Review and Low sections, each with its count", async ({
    page,
  }) => {
    const row = (pkg: string, impact: "low" | "review" | "high") =>
      availableUpdate(
        pkg,
        "2.0.0",
        [
          updateProject("proj-1", "api-gateway", [
            updateWorkspace(".", "lockfile", `npm update ${pkg}`),
          ]),
        ],
        { impact },
      );
    const updates = new UpdatesPage(page);
    await updates.signIn({
      rows: [
        row("left-pad", "low"),
        row("react", "high"),
        row("vue", "review"),
        row("chalk", "low"),
        row("next", "high"),
        row("debug", "low"),
      ],
    });
    await updates.goto();

    await expect(updates.sectionHeadings()).toHaveText([
      "High 2",
      "Review 1",
      "Low 3",
    ]);
    // Within a section, rows keep the order the API gives.
    await expect(
      updates
        .sectionRows("High impact updates")
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["react", "next"]);
    await expect(
      updates
        .sectionRows("Updates to review")
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["vue"]);
    await expect(
      updates
        .sectionRows("Low impact updates")
        .getByRole("heading", { level: 3 }),
    ).toHaveText(["left-pad", "chalk", "debug"]);
    await expectNoAxeViolations(page);
  });

  test("hides a section with no updates", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({
      rows: sampleUpdates.filter((row) => row["impact"] !== "review"),
    });
    await updates.goto();

    await expect(updates.sectionHeadings()).toHaveText(["High 1", "Low 1"]);
    await expect(page.getByRole("heading", { name: /^Review/ })).toHaveCount(0);
    await expect(
      page.getByRole("list", { name: "Updates to review" }),
    ).toHaveCount(0);
  });

  test("the project filter filters every section", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.sectionHeadings()).toHaveText([
      "High 1",
      "Review 1",
      "Low 1",
    ]);

    await updates.projectFilter.selectOption({ label: "api-gateway" });

    await expect(updates.sectionHeadings()).toHaveText(["High 1", "Low 1"]);
    await expect(updates.sectionRows("High impact updates")).toHaveText(
      /express/,
    );
    await expect(updates.sectionRows("Low impact updates")).toHaveText(
      /lodash/,
    );
  });

  test("the project filter keeps the rows of one project", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.rows()).toHaveCount(3);

    await updates.projectFilter.selectOption({ label: "shop" });

    await expect(updates.rows()).toHaveCount(1);
    await expect(updates.rows().first()).toContainText("monolog/monolog");
    await expect(page).toHaveURL(/\?project=proj-3$/);

    // The filter survives a reload.
    await page.reload();
    await expect(updates.rows()).toHaveCount(1);
    await expect(updates.projectFilter).toHaveValue("proj-3");

    await updates.projectFilter.selectOption({ label: "All projects" });
    await expect(updates.rows()).toHaveCount(3);
    expect(updates.requests).toEqual([
      "?tab=eligible",
      "?tab=eligible&project_id=proj-3",
      // The reload
      "?tab=eligible&project_id=proj-3",
      "?tab=eligible",
    ]);
  });

  test("a filtered row shows the impact and fixes the API rates for that project alone", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({
      projectRows: {
        "proj-1": [
          availableUpdate(
            "lodash",
            "4.17.21",
            [
              updateProject("proj-1", "api-gateway", [
                updateWorkspace(".", "lockfile", "npm update lodash"),
              ]),
            ],
            { impact: "review", impact_reasons: ["minor_jump"] },
          ),
        ],
      },
    });
    await updates.goto("/updates?project=proj-1");

    const lodash = updates.row("lodash");
    await expect(lodash.getByText("Review", { exact: true })).toBeVisible();
    await expect(lodash.getByRole("link", { name: /Fixes/ })).toHaveCount(0);
    await expect(lodash).toContainText("1 project");
    await expect(updates.rows()).toHaveCount(1);
  });

  test("expanding a row shows each project's workspaces and copies a command", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    const lodash = updates.row("lodash");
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
    await expect(web).toContainText("Lockfile only");
    await expect(web).toContainText("Dev");
    await expect(
      lodash.getByRole("heading", { name: "api-gateway" }),
    ).toBeVisible();

    await lodash
      .getByRole("button", {
        name: "Copy lodash in web-frontend packages/ui command",
      })
      .click();

    await expect(
      lodash.getByRole("status").filter({ hasText: "Copied" }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "npm update lodash --workspace packages/ui",
    );
    await expectNoAxeViolations(page);
  });

  test("shows each row's impact level with its reasons, changelog and the vulnerabilities it fixes", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    const express = updates.row("express");
    await expect(express.getByText("High impact")).toBeVisible();
    await expect(
      express.getByRole("list", { name: "Impact reasons" }),
    ).toHaveText(["Prod major jump", "Licence change"].join(""));
    await expect(
      express.getByRole("link", { name: "express changelog" }),
    ).toHaveAttribute("href", "https://expressjs.com");
    await expect(express.getByRole("link", { name: /Fixes/ })).toHaveCount(0);

    const monolog = updates.row("monolog/monolog");
    await expect(monolog.getByText("Review", { exact: true })).toBeVisible();
    await expect(monolog).toContainText("New dependencies: psr/log");

    const lodash = updates.row("lodash");
    await expect(lodash.getByText("Low impact")).toBeVisible();
    await expect(
      lodash.getByRole("link", { name: "lodash changelog" }),
    ).toHaveAttribute("href", "https://github.com/lodash/lodash/releases");
    const fixes = lodash.getByRole("link", { name: "Fixes 2 vulnerabilities" });
    await expect(fixes).toHaveAttribute(
      "href",
      "/org/org-123/vulnerabilities/CVE-2021-23337",
    );

    await expectNoAxeViolations(page);
  });

  test("says when there is nothing to update", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows: [] });
    await updates.goto();

    await expect(page.getByText("No updates to take")).toBeVisible();
  });

  test("offers a retry when the list cannot be loaded", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ fail: true });
    await updates.goto();

    await expect(
      page.getByText("The available updates could not be loaded."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("the sidebar links to the page", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.shell.goto("/tickets");

    await updates.shell.link("Dependency updates").click();

    await expect(page).toHaveURL(/\/updates$/);
    await expect(updates.heading).toHaveText("Dependency updates");
  });
});

test.describe("Too new updates", () => {
  test("a line under the list counts the too new updates and expands into them", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.rows()).toHaveCount(3);

    await expect(updates.tooNewLine).toHaveText(
      "2 more updates become eligible by Dec 2",
    );
    await expect(updates.tooNewLine).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("tab", { name: "Too new" })).toHaveCount(0);
    // The line comes from the eligible list; the too new list loads on expand.
    expect(updates.requests).toEqual(["?tab=eligible"]);

    await updates.tooNewLine.click();

    await expect(updates.tooNewLine).toHaveAttribute("aria-expanded", "true");
    const rows = updates.rows(updates.tooNewList);
    await expect(rows.getByRole("heading", { level: 3 })).toHaveText([
      "typescript",
      "symfony/console",
    ]);
    const typescript = updates.row("typescript", updates.tooNewList);
    await expect(typescript).toContainText("5.4.0 to 5.4.5");
    await expect(typescript).toContainText(
      "Eligible on Dec 2, 2099 in 1 project",
    );
    await expect(typescript).toContainText("5.4.6 eligible on Dec 4, 2099");
    expect(updates.requests).toEqual(["?tab=eligible", "?tab=too_new"]);
    await expect(updates.rows()).toHaveCount(3);
    await expectNoAxeViolations(page);

    await updates.tooNewLine.click();
    await expect(updates.tooNewList).toBeHidden();
  });

  test("the line counts and lists the filtered project's too new updates", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.tooNewLine).toContainText("2 more updates");

    await updates.projectFilter.selectOption({ label: "shop" });

    await expect(updates.tooNewLine).toHaveText(
      "1 more update becomes eligible by Dec 9",
    );
    await updates.tooNewLine.click();
    await expect(
      updates.rows(updates.tooNewList).getByRole("heading", { level: 3 }),
    ).toHaveText(["symfony/console"]);
    expect(updates.requests).toEqual([
      "?tab=eligible",
      "?tab=eligible&project_id=proj-3",
      "?tab=too_new&project_id=proj-3",
    ]);
  });

  test("hides the line when nothing is too new", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ tooNew: [] });
    await updates.goto();

    await expect(updates.rows()).toHaveCount(3);
    await expect(updates.tooNewLine).toHaveCount(0);
  });

  test("shows the line under an empty eligible list", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows: [] });
    await updates.goto();

    await expect(page.getByText("No updates to take")).toBeVisible();
    await expect(updates.tooNewLine).toHaveText(
      "2 more updates become eligible by Dec 2",
    );
  });

  test("an eligible row notes a newer version that is still too new", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await expect(updates.row("lodash")).toContainText(
      "4.17.22 eligible on Dec 3, 2099",
    );
    await expect(updates.row("express")).not.toContainText("eligible on");
  });
});

describeOnAPhone("On a phone", () => {
  test("the updates list does not scroll sideways, expanded or not", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.rows()).toHaveCount(3);
    await expectPageSweep(page);

    await updates
      .row("lodash")
      .getByRole("button", { name: "Projects and commands" })
      .click();
    await expectPageSweep(page);
  });
});

test.describe("Updates list signals", () => {
  const rows = [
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
        updateProject("proj-2", "web-frontend", [
          updateWorkspace(".", "lockfile", "npm update lodash"),
        ]),
      ],
      { is_new: true, done_count: 3, total_count: 5 },
    ),
    availableUpdate(
      "express",
      "4.19.0",
      [
        updateProject("proj-2", "web-frontend", [
          updateWorkspace(".", "lockfile", "npm update express"),
        ]),
      ],
      { eligible_on: "2026-11-20T09:00:00.000Z" },
    ),
  ];

  test("shows done counts, the new badge, stale projects and the versions date", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows, versionsAsOf: "2026-11-30T06:00:00.000Z" });
    await updates.goto();

    await expect(page.getByText("Versions as of Nov 30, 2026")).toBeVisible();
    const lodash = updates.row("lodash");
    await expect(lodash).toContainText("3 of 5 projects done");
    await expect(lodash.getByText("New", { exact: true })).toBeVisible();
    await expect(lodash).toContainText("1 stale project");
    const express = updates.row("express");
    await expect(express).toContainText("0 of 1 projects done");
    await expect(express.getByText("New", { exact: true })).toHaveCount(0);
    await expect(express.getByText(/stale/i)).toHaveCount(0);

    await lodash.getByRole("button", { name: "Projects and commands" }).click();
    const gateway = lodash.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "api-gateway" }),
    });
    const web = lodash.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "web-frontend" }),
    });
    await expect(gateway.getByText("Stale", { exact: true })).toBeVisible();
    await expect(web.getByText("Stale", { exact: true })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("says when the versions were never fetched", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows, versionsAsOf: null });
    await updates.goto();

    await expect(updates.rows()).toHaveCount(2);
    await expect(page.getByText(/Versions as of/)).toHaveCount(0);
  });
});

test.describe("Updates list install scripts", () => {
  test("names new install scripts among a row's impact reasons, with lower ones after", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({
      rows: [
        availableUpdate(
          "esbuild",
          "0.25.0",
          [
            updateProject("proj-1", "api-gateway", [
              updateWorkspace(".", "lockfile", "npm update esbuild"),
            ]),
          ],
          { impact: "high", impact_reasons: ["install_scripts", "dev_only"] },
        ),
      ],
    });
    await updates.goto();

    const esbuild = updates.row("esbuild");
    await expect(esbuild.getByText("High impact")).toBeVisible();
    await expect(
      esbuild
        .getByRole("list", { name: "Impact reasons" })
        .getByRole("listitem"),
    ).toHaveText(["New install scripts", "Dev only"]);
    await expectNoAxeViolations(page);
  });
});
