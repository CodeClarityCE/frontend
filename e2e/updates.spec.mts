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

    // A collapsed row shows the name, versions, impact level, project count, fixes and Hold.
    const lodash = updates.row("lodash");
    await expect(lodash).toHaveText(
      "lodash4.17.15, 4.17.19 to 4.17.21Low impact2 projectsFixes 2 vulnerabilities Hold",
    );
    await expect(updates.row("express")).toHaveText(
      "express4.18.0 to 5.1.0High impact1 project Hold",
    );
    await expect(updates.row("monolog/monolog")).toHaveText(
      "monolog/monolog2.9.1 to 2.10.0Review1 project Hold",
    );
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

  test("clicking a row opens its side sheet with the changelog, impact, details and projects in order", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    // A click on the row's versions, not only on its name, opens the sheet.
    await updates.row("lodash").getByText("4.17.15, 4.17.19 to").click();

    const sheet = updates.sheet("lodash");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { level: 3 })).toHaveText([
      "Changes",
      "Impact",
      "Details",
      "Projects and commands",
    ]);
    await expect(
      sheet.getByRole("link", { name: "lodash changelog" }),
    ).toHaveAttribute("href", "https://github.com/lodash/lodash/releases");
    await expect(sheet.getByText("Low impact")).toBeVisible();
    await expect(
      sheet.getByRole("list", { name: "Impact reasons" }),
    ).toHaveText("Prod patch jump");
    const details = sheet.getByRole("region", { name: "Details" });
    await expect(details).toContainText("Same major");
    await expect(details).toContainText("npm");
    await expect(details).toContainText("Patch");
    await expect(details).toContainText(
      "Eligible since Nov 28, 2026 in 2 projects",
    );
    await expect(details).toContainText("4.17.22 eligible on Dec 3, 2099");
    await expect(details).toContainText("0 of 2 projects done");

    const web = sheet.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: "web-frontend" }),
    });
    await expect(web).toContainText("Manifest change");
    await expect(web).toContainText("packages/ui");
    await expect(web).toContainText("Lockfile only");
    await expect(web).toContainText("Dev");
    await expect(
      sheet.getByRole("heading", { name: "api-gateway" }),
    ).toBeVisible();

    await sheet
      .getByRole("button", {
        name: "Copy lodash in web-frontend packages/ui command",
      })
      .click();
    await expect(
      sheet.getByRole("status").filter({ hasText: "Copied" }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "npm update lodash --workspace packages/ui",
    );
    await expectNoAxeViolations(page);
  });

  test("Escape closes the sheet and returns focus to the row that opened it", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    // Opened by a click outside the row's name.
    await updates.row("express").getByText("1 project").click();
    const sheet = updates.sheet("express");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(sheet).toBeHidden();
    await expect(updates.rowButton("express")).toBeFocused();

    // Opened from the keyboard.
    await updates.rowButton("monolog/monolog").focus();
    await page.keyboard.press("Enter");
    await expect(updates.sheet("monolog/monolog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(updates.rowButton("monolog/monolog")).toBeFocused();
  });

  test("Hold and the fixes link do not open the sheet", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates
      .row("lodash")
      .getByRole("button", { name: "Hold lodash 4.17.21" })
      .click();

    await expect(
      page.getByRole("dialog", { name: "Hold lodash 4.17.21" }),
    ).toBeVisible();
    await expect(updates.sheet("lodash")).toHaveCount(0);
    await page.keyboard.press("Escape");

    await updates
      .row("lodash")
      .getByRole("link", { name: "Fixes 2 vulnerabilities" })
      .click();
    await expect(page).toHaveURL(/\/vulnerabilities\/CVE-2021-23337$/);
    await expect(updates.sheet("lodash")).toHaveCount(0);
  });

  test("shows each row's impact level with its reasons, changelog and the vulnerabilities it fixes", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await expect(updates.row("express").getByText("High impact")).toBeVisible();
    await expect(
      updates.row("express").getByRole("link", { name: /Fixes/ }),
    ).toHaveCount(0);
    await updates.rowButton("express").click();
    const express = updates.sheet("express");
    await expect(
      express.getByRole("list", { name: "Impact reasons" }),
    ).toHaveText(["Prod major jump", "Licence change"].join(""));
    await expect(
      express.getByRole("link", { name: "express changelog" }),
    ).toHaveAttribute("href", "https://expressjs.com");
    await expect(
      express.getByRole("region", { name: "Details" }),
    ).toContainText("Latest");
    await page.keyboard.press("Escape");

    await expect(
      updates.row("monolog/monolog").getByText("Review", { exact: true }),
    ).toBeVisible();
    await updates.rowButton("monolog/monolog").click();
    const monolog = updates.sheet("monolog/monolog");
    await expect(monolog).toContainText("New dependencies: psr/log");
    await expect(monolog).toContainText("No changelog");
    await expect(
      monolog.getByRole("region", { name: "Details" }),
    ).toContainText("Packagist");
    await page.keyboard.press("Escape");

    const lodash = updates.row("lodash");
    await expect(lodash.getByText("Low impact")).toBeVisible();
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
    expect(updates.requests).toEqual(["?tab=eligible", "?tab=too_new"]);
    await expect(updates.rows()).toHaveCount(3);
    await expectNoAxeViolations(page);

    await updates.rowButton("typescript", updates.tooNewList).click();
    const details = updates
      .sheet("typescript")
      .getByRole("region", { name: "Details" });
    await expect(details).toContainText("Eligible on Dec 2, 2099 in 1 project");
    await expect(details).toContainText("5.4.6 eligible on Dec 4, 2099");
    await page.keyboard.press("Escape");
    await expect(updates.sheet("typescript")).toBeHidden();
    await expect(
      updates.rowButton("typescript", updates.tooNewList),
    ).toBeFocused();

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

    await updates.rowButton("lodash").click();
    await expect(updates.sheet("lodash")).toContainText(
      "4.17.22 eligible on Dec 3, 2099",
    );
    await page.keyboard.press("Escape");
    await updates.rowButton("express").click();
    await expect(updates.sheet("express")).not.toContainText("eligible on");
  });
});

// Row keys of the sample rows, as the URL names them.
const EXPRESS = "package:npm:express:latest:5.1.0";
const MONOLOG = "package:packagist:monolog/monolog:same_major:2.10.0";
const LODASH = "package:npm:lodash:same_major:4.17.21";
const TYPESCRIPT = "package:npm:typescript:same_major:5.4.5";
const SYMFONY = "package:packagist:symfony/console:same_major:6.4.2";

test.describe("Update sheet links and keyboard", () => {
  test("opening a sheet puts its update in the URL beside the project filter, and closing takes it out", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto("/updates?project=proj-1");
    await expect(updates.rows()).toHaveCount(2);

    await updates.rowButton("lodash").click();
    await expect(updates.sheet("lodash")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(LODASH);
    expect(updates.query("project")).toBe("proj-1");
    // Opening the sheet keeps the page: the list is not loaded again.
    expect(updates.requests).toEqual(["?tab=eligible&project_id=proj-1"]);

    await page.keyboard.press("Escape");
    await expect(updates.sheet("lodash")).toBeHidden();
    await expect.poll(() => updates.query("update")).toBeNull();
    expect(updates.query("project")).toBe("proj-1");
    await expect(updates.rowButton("lodash")).toBeFocused();
    expect(updates.requests).toEqual(["?tab=eligible&project_id=proj-1"]);
  });

  test("a link with an update's key opens its sheet, also after a reload", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto(`/updates?update=${encodeURIComponent(MONOLOG)}`);

    await expect(updates.sheet("monolog/monolog")).toBeVisible();
    await page.reload();
    await expect(updates.sheet("monolog/monolog")).toBeVisible();

    // Closing hands focus to the linked row.
    await page.keyboard.press("Escape");
    await expect(updates.sheet("monolog/monolog")).toBeHidden();
    await expect(updates.rowButton("monolog/monolog")).toBeFocused();
  });

  test("an unknown key opens nothing and shows no error", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto("/updates?update=package%3Anpm%3Agone%3Alatest%3A1.0.0");

    await expect(updates.rows()).toHaveCount(3);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByText("could not be loaded")).toHaveCount(0);
  });

  test("a link with a too new update's key expands the line and opens its sheet", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto(`/updates?update=${encodeURIComponent(TYPESCRIPT)}`);

    await expect(updates.sheet("typescript")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(updates.tooNewLine).toHaveAttribute("aria-expanded", "true");
    await expect(
      updates.rowButton("typescript", updates.tooNewList),
    ).toBeFocused();
  });

  test("an unknown key leaves the too new line collapsed", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto("/updates?update=package%3Anpm%3Agone%3Alatest%3A1.0.0");

    await expect.poll(() => updates.requests).toContain("?tab=too_new");
    await expect(updates.tooNewLine).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("next and previous move through the sections in list order, by button and by J and K", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates.rowButton("express").focus();
    await page.keyboard.press("Enter");
    await expect(updates.sheet("express")).toBeVisible();
    await expect(updates.previousButton).toBeDisabled();
    await expect(updates.nextButton).toHaveAttribute("aria-keyshortcuts", "J");
    await expect(updates.previousButton).toHaveAttribute(
      "aria-keyshortcuts",
      "K",
    );

    // High, then Review, then Low.
    await updates.nextButton.click();
    await expect(updates.sheet("monolog/monolog")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(MONOLOG);

    await page.keyboard.press("j");
    await expect(updates.sheet("lodash")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(LODASH);
    // The too new rows are collapsed, so the list ends here.
    await expect(updates.nextButton).toBeDisabled();
    await page.keyboard.press("j");
    await expect(updates.sheet("lodash")).toBeVisible();

    await page.keyboard.press("k");
    await expect(updates.sheet("monolog/monolog")).toBeVisible();
    await updates.previousButton.click();
    await expect(updates.sheet("express")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(EXPRESS);
    // Only the opening row went to the server, never the moves.
    expect(updates.requests).toEqual(["?tab=eligible"]);

    // Closing hands focus to the row last shown.
    await page.keyboard.press("j");
    await expect(updates.sheet("monolog/monolog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(updates.rowButton("monolog/monolog")).toBeFocused();
    await expectNoAxeViolations(page);
  });

  test("J and K do nothing while typing or with a modifier", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto(`/updates?update=${encodeURIComponent(EXPRESS)}`);
    await expect(updates.sheet("express")).toBeVisible();

    await page.keyboard.press("Control+j");
    await page.keyboard.press("Shift+J");
    await expect(updates.sheet("express")).toBeVisible();
    expect(updates.query("update")).toBe(EXPRESS);
  });

  test("with the too new line expanded, next goes on into its rows", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await updates.tooNewLine.click();
    await expect(updates.rows(updates.tooNewList)).toHaveCount(2);

    await updates.rowButton("lodash").click();
    await updates.nextButton.click();
    await expect(updates.sheet("typescript")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(TYPESCRIPT);
    await page.keyboard.press("j");
    await expect(updates.sheet("symfony/console")).toBeVisible();
    await expect.poll(() => updates.query("update")).toBe(SYMFONY);
    await expect(updates.nextButton).toBeDisabled();

    await page.keyboard.press("Escape");
    await expect(
      updates.rowButton("symfony/console", updates.tooNewList),
    ).toBeFocused();
  });

  test("the held view opens a held update from its link, and moves between held updates", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    const expressHeld = `${EXPRESS}:hold:hold-1`;
    await updates.goto(
      `/updates?view=held&update=${encodeURIComponent(expressHeld)}`,
    );

    await expect(updates.sheet("express")).toBeVisible();
    await page.keyboard.press("j");
    await expect(updates.sheet("axios")).toBeVisible();
    await expect
      .poll(() => updates.query("update"))
      .toBe("package:npm:axios:same_major:1.7.0:hold:hold-2");
    expect(updates.query("view")).toBe("held");

    await page.keyboard.press("Escape");
    await expect(
      updates.rowButton(
        "axios",
        page.getByRole("list", { name: "Held updates" }),
      ),
    ).toBeFocused();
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

    await updates.rowButton("lodash").click();
    await expect(updates.rowButton("lodash")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expectPageSweep(page);
  });

  test("a row expands inline with the sheet's content instead of opening a sheet", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    const lodash = updates.row("lodash");
    const toggle = updates.rowButton("lodash");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await lodash.getByText("2 projects").click();

    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(lodash.getByRole("heading", { level: 4 })).toHaveText([
      "Changes",
      "Impact",
      "Details",
      "Projects and commands",
    ]);
    await expect(
      lodash.getByRole("link", { name: "lodash changelog" }),
    ).toBeVisible();
    await expect(
      lodash.getByRole("link", { name: "lodash compare source" }),
    ).toBeVisible();
    await expect(
      lodash.getByRole("button", {
        name: "Copy lodash diff published package command",
      }),
    ).toBeVisible();
    await expect(lodash.getByRole("region", { name: "Details" })).toContainText(
      "0 of 2 projects done",
    );
    await expect(
      lodash.getByRole("button", {
        name: "Copy lodash in web-frontend packages/ui command",
      }),
    ).toBeVisible();
    await expectNoAxeViolations(page);

    // Clicking inside the expansion keeps it open; the name collapses it.
    await lodash.getByRole("region", { name: "Details" }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(lodash.getByRole("region", { name: "Details" })).toHaveCount(
      0,
    );
  });

  test("a link with an update's key expands that row", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto(`/updates?update=${encodeURIComponent(LODASH)}`);

    await expect(updates.rowButton("lodash")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await updates.rowButton("lodash").click();
    await expect.poll(() => updates.query("update")).toBeNull();
  });

  test("collapsing the too new line closes its expanded row", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await updates.tooNewLine.click();
    await updates.rowButton("typescript", updates.tooNewList).click();
    await expect.poll(() => updates.query("update")).toBe(TYPESCRIPT);

    await updates.tooNewLine.click();
    await expect(updates.tooNewList).toBeHidden();
    await expect.poll(() => updates.query("update")).toBeNull();
  });

  test("Hold opens the hold dialog and does not expand the row", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates
      .row("express")
      .getByRole("button", { name: "Hold express 5.1.0" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Hold express 5.1.0" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(updates.rowButton("express")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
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

  test("shows done counts, the new dot, stale projects and the versions date", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ rows, versionsAsOf: "2026-11-30T06:00:00.000Z" });
    await updates.goto();

    await expect(page.getByText("Versions as of Nov 30, 2026")).toBeVisible();
    await expect(
      updates
        .row("lodash")
        .getByRole("img", { name: "New since your last visit" }),
    ).toBeVisible();
    await expect(
      updates
        .row("express")
        .getByRole("img", { name: "New since your last visit" }),
    ).toHaveCount(0);

    await updates.rowButton("express").click();
    const express = updates.sheet("express");
    await expect(express).toContainText("0 of 1 projects done");
    await expect(express.getByText(/stale/i)).toHaveCount(0);
    await page.keyboard.press("Escape");

    await updates.rowButton("lodash").click();
    const lodash = updates.sheet("lodash");
    await expect(lodash).toContainText("3 of 5 projects done");
    await expect(lodash).toContainText("1 stale project");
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

    await expect(updates.row("esbuild").getByText("High impact")).toBeVisible();
    await updates.rowButton("esbuild").click();
    const esbuild = updates.sheet("esbuild");
    await expect(
      esbuild
        .getByRole("list", { name: "Impact reasons" })
        .getByRole("listitem"),
    ).toHaveText(["New install scripts", "Dev only"]);
    await expectNoAxeViolations(page);
  });
});

test.describe("Source and published changes", () => {
  test("links each package's source changes next to its changelog, by commits or by tags", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates.rowButton("lodash").click();
    const lodash = updates.sheet("lodash");
    const changes = lodash.getByRole("list", { name: "Members' changes" });
    await expect(
      changes.getByRole("link", { name: "lodash compare source" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/lodash/lodash/compare/2da024c3b4f9947a48517639de7560457cd4ec6c...f299b52f39486275a9e6483b60a410e06520c538",
    );
    await expect(changes.getByRole("link")).toHaveText([
      /Changelog/,
      /Compare source/,
    ]);
    await page.keyboard.press("Escape");

    await updates.rowButton("express").click();
    await expect(
      updates
        .sheet("express")
        .getByRole("link", { name: "express compare source" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/expressjs/express/compare/v4.18.0...v5.1.0",
    );
    await expectNoAxeViolations(page);
  });

  test("links a GitLab package to GitLab's compare view", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({
      rows: [
        availableUpdate(
          "@gitlab/ui",
          "87.0.0",
          [
            updateProject("proj-2", "web-frontend", [
              updateWorkspace(".", "lockfile", "npm update @gitlab/ui", {
                resolved_version: "86.0.0",
              }),
            ]),
          ],
          {
            resolved_versions: ["86.0.0"],
            source_changes: {
              url: "https://gitlab.com/gitlab-org/gitlab-ui/-/compare/v86.0.0...v87.0.0",
              host: "gitlab",
              built_from: "tags",
            },
          },
        ),
      ],
    });
    await updates.goto();

    await updates.rowButton("@gitlab/ui").click();
    await expect(
      updates
        .sheet("@gitlab/ui")
        .getByRole("link", { name: "@gitlab/ui compare source" }),
    ).toHaveAttribute(
      "href",
      "https://gitlab.com/gitlab-org/gitlab-ui/-/compare/v86.0.0...v87.0.0",
    );
  });

  test("an npm package offers its published changes command to copy", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates.rowButton("lodash").click();
    const sheet = updates.sheet("lodash");
    const diff = sheet.getByRole("group", {
      name: "lodash diff published package",
    });
    await expect(diff).toContainText("Diff published package");
    await expect(diff.locator("code")).toHaveText(
      "npm diff --diff=lodash@4.17.15 --diff=lodash@4.17.21",
    );

    await diff
      .getByRole("button", {
        name: "Copy lodash diff published package command",
      })
      .click();
    await expect(
      diff.getByRole("status").filter({ hasText: "Copied" }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "npm diff --diff=lodash@4.17.15 --diff=lodash@4.17.21",
    );
  });

  test("a Packagist package without a repository has neither a compare link nor a command", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await updates.rowButton("monolog/monolog").click();
    const sheet = updates.sheet("monolog/monolog");
    await expect(sheet).toContainText("No changelog");
    await expect(
      sheet.getByRole("link", { name: /compare source/i }),
    ).toHaveCount(0);
    await expect(sheet).not.toContainText("Diff published package");
    await expect(sheet.locator("code", { hasText: "npm diff" })).toHaveCount(0);
  });
});
