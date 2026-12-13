import { expect, test } from "@playwright/test";

import {
  expectNoAxeViolations,
  expectVisibleFocus,
  waitForAnimations,
} from "./helpers/a11y.mjs";
import { expectMainSnapshot } from "./helpers/aria-snapshot.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { expectScreenshots } from "./helpers/screenshots.mjs";
import {
  membership,
  ORG,
  organization,
  OrgSettingsPage,
} from "./pages/org-settings.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Organisations list", () => {
  test("lists each organisation with the user's role and opens one", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();

    await expect(orgs.heading).toHaveText("Organisations");
    await expect(orgs.rows()).toHaveCount(3);
    await expect(orgs.rows().first()).toContainText("Test Organization");
    await expect(orgs.rows().first()).toContainText("Owner");
    await expect(orgs.rows().nth(1)).toContainText("Member");
    await expect(orgs.rows().nth(2)).toContainText("Personal");
    // Member count and join date come from the membership row
    await expect(orgs.rows().first().locator("td")).toHaveText([
      /Test Organization/,
      "Owner",
      "3",
      "Jan 15, 2024",
      /Leave/,
    ]);
    await expect(orgs.rows().nth(1).locator("td").nth(2)).toHaveText("12");
    await expect(orgs.rows().nth(1).locator("td").nth(3)).toHaveText(
      "Mar 02, 2025",
    );

    await orgs.table.getByRole("link", { name: "Test Organization" }).click();

    await expect(page).toHaveURL(new RegExp(`/orgs/manage/main/${ORG}/?$`));
  });

  test("the filter narrows the rows and says when nothing matches", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();

    await orgs.filter.fill("research");

    await expect(orgs.rows()).toHaveCount(1);
    await expect(orgs.rows()).toContainText("Research Lab");

    await orgs.filter.fill("nothing like this");

    await expect(orgs.rows()).toHaveText(["No organisations match."]);
  });

  test("only an owner can delete, and nobody can leave a personal one", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();

    const owned = orgs.rows().nth(0);
    const joined = orgs.rows().nth(1);
    const personal = orgs.rows().nth(2);
    await expect(owned.getByRole("button", { name: /^Delete/ })).toBeVisible();
    await expect(joined.getByRole("button", { name: /^Leave/ })).toBeVisible();
    await expect(joined.getByRole("button", { name: /^Delete/ })).toHaveCount(
      0,
    );
    await expect(personal.getByRole("button")).toHaveCount(0);
  });

  test("deleting asks first, keeps focus in the dialog and then deletes", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();

    const trigger = page.getByRole("button", {
      name: "Delete Test Organization",
    });
    await trigger.click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete Test Organization?",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("cannot be undone");

    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      await expect(dialog.locator(":focus")).toHaveCount(1);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(orgs.writes).toEqual([]);

    await trigger.click();
    await dialog.getByRole("button", { name: "Delete organisation" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Deleted Test Organization")).toBeVisible();
    expect(orgs.writes).toEqual([`DELETE /org/${ORG}`]);
  });

  test("an organisation with none sees the owl and Create an organisation", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({ memberships: [] });
    await orgs.gotoList();

    await expect(
      page.getByRole("heading", { name: "No organisations yet" }),
    ).toBeVisible();
    await expectPageSweep(page);
    await expectMainSnapshot(page, "orgs-empty");
    await page.getByRole("link", { name: "Create an organisation" }).click();

    await expect(page).toHaveURL(/\/orgs\/add\/?$/);
  });

  test("a failed load says so and can be retried", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({ failList: true });
    await orgs.gotoList();

    await expect(
      page.getByText("The organisations could not be loaded."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("Tab reaches the actions, filter and rows with visible focus", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();
    await expect(orgs.rows()).toHaveCount(3);

    const newOrg = page.getByRole("link", { name: "New organisation" });
    await newOrg.focus();
    await expectVisibleFocus(newOrg);
    await page.keyboard.press("Tab");
    await expectVisibleFocus(orgs.filter);
    await page.keyboard.press("Tab");
    await expectVisibleFocus(orgs.table.getByRole("button", { name: "Name" }));

    const link = orgs.table.getByRole("link", { name: "Test Organization" });
    await link.focus();
    await expectVisibleFocus(link);
    await page.keyboard.press("Tab");
    await expectVisibleFocus(
      page.getByRole("button", { name: "Leave Test Organization" }),
    );
  });

  test("passes axe and matches the screenshots", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();
    await expect(orgs.rows()).toHaveCount(3);

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "orgs-list");
    await expectScreenshots(page, "orgs-list");
  });
});

test.describe("Create an organisation", () => {
  test("shows errors on the fields before sending anything", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoCreate();

    await expect(orgs.heading).toHaveText("New organisation");
    await page.getByRole("button", { name: "Create organisation" }).click();

    const name = page.getByRole("textbox", { name: "Name" });
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("A name is required")).toBeVisible();
    await expect(page.getByText("A description is required")).toBeVisible();
    await expect(name).toHaveAccessibleDescription(/A name is required/);

    await name.fill("x");
    await page.getByRole("button", { name: "Create organisation" }).click();
    await expect(page.getByText("At least 2 characters").first()).toBeVisible();
    expect(orgs.created).toEqual([]);

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "orgs-create-errors");
    await expectScreenshots(page, "orgs-create-errors");
  });

  test("a double click creates it once and opens its overview", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoCreate();

    await page.getByRole("textbox", { name: "Name" }).fill("Research Lab");
    await page
      .getByRole("textbox", { name: "Description" })
      .fill("Ecosystem studies");
    await page.getByRole("button", { name: "Create organisation" }).dblclick();

    await expect(page).toHaveURL(/\/orgs\/manage\/main\/org-new\/?$/);
    expect(orgs.created).toEqual([
      expect.objectContaining({
        name: "Research Lab",
        description: "Ecosystem studies",
      }),
    ]);
  });

  test("passes axe and matches the screenshots", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoCreate();
    await expect(orgs.heading).toBeVisible();

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "orgs-create");
    await expectScreenshots(page, "orgs-create");
  });
});

test.describe("Organisation overview", () => {
  test("the policies answer does not say license policies allow or block", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    await page.getByRole("button", { name: "What are policies?" }).click();
    const main = page.locator("#main-content");
    await expect(main).toContainText("licenses projects should not use");
    await expect(main).not.toContainText(/\ballow\b|\bblock\b/i);
  });

  test("shows the organisation, its settings pages and one page title", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    await expect(orgs.heading).toHaveCount(1);
    await expect(orgs.heading).toHaveText("Organisation overview");
    const card = page.getByRole("region", { name: "Organisation" });
    await expect(card).toContainText("Test Organization");
    await expect(card).toContainText("Owner");
    await expect(card).toContainText("@johndoe");

    const main = page.locator("#main-content");
    for (const name of [
      "Members",
      "Invites",
      "Integrations",
      "Analyzers",
      "Policies",
      "Exceptions",
      "Organization tokens",
      "Audit logs",
    ]) {
      await expect(
        main.getByRole("link", { name: new RegExp(`^${name}`) }),
      ).toBeVisible();
    }
  });

  test("a member sees only the pages they can use, and no delete", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 3 }),
    });
    await orgs.gotoOverview();

    const main = page.locator("#main-content");
    await expect(main.getByRole("link", { name: /^Policies/ })).toBeVisible();
    await expect(main.getByRole("link", { name: /^Members/ })).toHaveCount(0);
    await expect(main.getByRole("link", { name: /^Integrations/ })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Leave organisation" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Delete organisation" }),
    ).toHaveCount(0);
    await expect(orgs.subLink("Members")).toHaveCount(0);
  });

  test("leaving asks first, then goes back to the list", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    const trigger = page.getByRole("button", { name: "Leave organisation" });
    await trigger.click();
    const dialog = page.getByRole("alertdialog", {
      name: "Leave Test Organization?",
    });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);

    await dialog.getByRole("button", { name: "Leave organisation" }).click();

    await expect(page).toHaveURL(/\/orgs\/list\/?$/);
    expect(orgs.writes).toEqual([`POST /org/${ORG}/leave_org`]);
  });

  test("the last owner cannot leave and is told why", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      failWrite: { status: 400, error_code: "CannotLeaveAsLastOwner" },
    });
    await orgs.gotoOverview();

    await page.getByRole("button", { name: "Leave organisation" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Leave organisation" })
      .click();

    await expect(page.getByText(/You are the last owner/)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/orgs/manage/main/${ORG}/?$`));
  });

  test("the auto-resolve switch saves the setting", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    const patch = page.waitForRequest(
      (r) => r.method() === "PATCH" && r.url().endsWith(`/org/${ORG}/settings`),
    );
    await orgs.gotoOverview();

    const toggle = page.getByRole("switch", {
      name: "Resolve tickets automatically",
    });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();

    expect((await patch).postDataJSON()).toEqual({
      auto_resolve_tickets: true,
    });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  test("Tab reaches the settings links and actions with visible focus", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    const main = page.locator("#main-content");
    const members = main.getByRole("link", { name: /^Members/ });
    await members.focus();
    await expectVisibleFocus(members);
    await page.keyboard.press("Tab");
    await expectVisibleFocus(main.getByRole("link", { name: /^Invites/ }));

    const toggle = page.getByRole("switch", {
      name: "Resolve tickets automatically",
    });
    await toggle.focus();
    await expectVisibleFocus(toggle);
    await page.keyboard.press("Tab");
    await expectVisibleFocus(
      page.getByRole("switch", { name: "Use service level targets" }),
    );

    const leave = page.getByRole("button", { name: "Leave organisation" });
    await leave.focus();
    await expectVisibleFocus(leave);
  });

  test("passes axe and matches the screenshots", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();
    await expect(orgs.heading).toBeVisible();

    await expectNoAxeViolations(page);
    await expectPageSweep(page);
    await expectMainSnapshot(page, "org-overview");
    await expectScreenshots(page, "org-overview");

    await page.getByRole("button", { name: "Delete organisation" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    // Measure contrast once the dialog has finished fading in.
    await waitForAnimations(page);
    await expectNoAxeViolations(page);
    await expectPageSweep(page);
  });
});

test.describe("Minimum release age setting", () => {
  test("an admin sets it beside the freshness threshold, 0 included", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", {
        minimum_release_age_days: 2,
      }),
    });
    await orgs.gotoOverview();

    const field = page.getByRole("spinbutton", {
      name: "Minimum release age (days)",
    });
    await expect(field).toHaveValue("2");
    const form = page.locator("form").filter({ has: field });

    await field.fill("366");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByRole("alert")).toHaveText(
      "Enter a whole number of days from 0 to 365.",
    );

    const patch = page.waitForRequest(
      (r) => r.method() === "PATCH" && r.url().endsWith(`/org/${ORG}/settings`),
    );
    await field.fill("0");
    await form.getByRole("button", { name: "Save" }).click();
    expect((await patch).postDataJSON()).toEqual({
      minimum_release_age_days: 0,
    });
    await expect(
      page.getByText("Updates are now offered as soon as they are published"),
    ).toBeVisible();
    await expect(form.getByRole("alert")).toHaveCount(0);
  });

  test("a member who is not an admin does not see it", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 3 }),
    });
    await orgs.gotoOverview();
    await expect(
      page.getByRole("button", { name: "Leave organisation" }),
    ).toBeVisible();

    await expect(
      page.getByRole("spinbutton", { name: "Minimum release age (days)" }),
    ).toHaveCount(0);
  });
});

test.describe("AI scans (preview) setting", () => {
  test("an admin turns AI scans on and off", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", {
        role: 1,
        ai_scans_enabled: false,
      }),
    });
    await orgs.gotoOverview();

    const card = page.getByRole("region", { name: "AI scans (preview)" });
    await expect(card).toContainText("reads a project's source");
    const toggle = card.getByRole("switch", { name: "Turn on AI scans" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");

    const on = page.waitForRequest(
      (r) => r.method() === "PATCH" && r.url().endsWith(`/org/${ORG}/settings`),
    );
    await toggle.click();
    expect((await on).postDataJSON()).toEqual({ ai_scans_enabled: true });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText("AI scans are on")).toBeVisible();

    const off = page.waitForRequest(
      (r) => r.method() === "PATCH" && r.url().endsWith(`/org/${ORG}/settings`),
    );
    await toggle.click();
    expect((await off).postDataJSON()).toEqual({ ai_scans_enabled: false });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(
      page.getByText("AI scans are off. Queued scans were cancelled"),
    ).toBeVisible();
  });

  test("a refused switch goes back and says why", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 1 }),
    });
    await page.route(`**/api/org/${ORG}/settings`, (route) =>
      route.fulfill({
        status: 403,
        json: {
          status_code: 403,
          status: "failure",
          error_code: "NotAuthorized",
          error_message: "Not authorized",
        },
      }),
    );
    await orgs.gotoOverview();

    const toggle = page.getByRole("switch", { name: "Turn on AI scans" });
    await toggle.click();
    await expect(
      page.getByText("You do not have permission to change this setting"),
    ).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  test("a moderator does not see it", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 2 }),
    });
    await orgs.gotoOverview();
    await expect(
      page.getByRole("button", { name: "Leave organisation" }),
    ).toBeVisible();

    await expect(
      page.getByRole("region", { name: "AI scans (preview)" }),
    ).toHaveCount(0);
  });
});

test.describe("Organisation settings in the sidebar", () => {
  test("lists the organisation pages and marks the current one", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    await expect(orgs.orgNav.getByRole("link")).toHaveText([
      "Overview",
      "Members",
      "Invites",
      "Integrations",
      "Analyzers",
      "Policies",
      "Exceptions",
      "Organization tokens",
      "Audit logs",
    ]);
    await expect(orgs.subLink("Overview")).toHaveAttribute(
      "aria-current",
      "page",
    );

    await orgs.subLink("Policies").click();

    await expect(page).toHaveURL(new RegExp(`/orgs/manage/policies/${ORG}/?$`));
    await expect(orgs.subLink("Policies")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(orgs.subLink("Overview")).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("Tab moves through the sub-items with visible focus", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();

    await orgs.shell.link("Organisation settings").focus();
    await page.keyboard.press("Tab");
    await expectVisibleFocus(orgs.subLink("Overview"));
    await page.keyboard.press("Tab");
    await expectVisibleFocus(orgs.subLink("Members"));
  });

  test("the sub-items are hidden outside the organisation settings", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.shell.goto("/datasets");

    await expect(orgs.shell.link("Organisation settings")).toBeVisible();
    await expect(orgs.orgNav).toHaveCount(0);
  });

  test("a moderator sees no Audit logs, which need an admin", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Test Organization", { role: 2 }),
    });
    await orgs.gotoOverview();

    await expect(orgs.orgNav.getByRole("link")).toHaveText([
      "Overview",
      "Members",
      "Invites",
      "Policies",
      "Exceptions",
    ]);
  });

  test("a personal organisation has no Members or Invites", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn({
      org: organization(ORG, "Personal space", { personal: true }),
      memberships: [membership(organization(ORG, "Personal space"))],
    });
    await orgs.gotoOverview();

    await expect(orgs.orgNav.getByRole("link")).toHaveText([
      "Overview",
      "Integrations",
      "Analyzers",
      "Policies",
      "Exceptions",
      "Organization tokens",
      "Audit logs",
    ]);
  });
});

describeOnAPhone("On a phone", () => {
  test("the organisations list does not scroll sideways", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoList();
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");

    await expectPageSweep(page);
    await expectScreenshots(page, "organisations-list");
  });

  test("the organisation form does not scroll sideways", async ({ page }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoCreate();
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.waitForLoadState("networkidle");

    await expectPageSweep(page);
    await expectScreenshots(page, "organisation-form");
  });

  test("the organisation overview fits without scrolling sideways", async ({
    page,
  }) => {
    const orgs = new OrgSettingsPage(page);
    await orgs.signIn();
    await orgs.gotoOverview();
    await expect(orgs.heading).toBeVisible();
    await expectPageSweep(page);
    await expectScreenshots(page, "org-overview");
  });
});
