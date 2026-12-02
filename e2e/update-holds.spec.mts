import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import { UpdatesPage } from "./pages/updates.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

test.describe("Update holds", () => {
  test("the hold dialog places a hold on a row's update and reloads the list", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await expect(updates.rows()).toHaveCount(3);

    await updates
      .row("lodash")
      .getByRole("button", { name: "Hold lodash 4.17.21" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Hold lodash 4.17.21" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Where")).toHaveValue("proj-1");
    await expect(
      dialog.getByRole("radio", {
        name: "A version after 4.17.21 is published",
      }),
    ).toBeChecked();
    await expectNoAxeViolations(page);

    // A reason is required.
    await dialog.getByRole("button", { name: "Place hold" }).click();
    await expect(dialog.getByText("A reason is required")).toBeVisible();
    expect(updates.placed).toEqual([]);

    await dialog
      .getByLabel("Where")
      .selectOption({ label: "In every project of the organization" });
    await dialog
      .getByRole("radio", { name: "A version after the 4.x line is published" })
      .click();
    await dialog.getByLabel("Reason").fill("  Breaks the date helpers  ");
    await dialog
      .getByLabel("Issue link (optional)")
      .fill("https://github.com/acme/web/issues/7");
    await dialog.getByRole("button", { name: "Place hold" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("lodash 4.17.21 is on hold")).toBeVisible();
    expect(updates.placed).toEqual([
      {
        package: "lodash",
        ecosystem: "npm",
        held_version: "4.17.21",
        bound_kind: "major",
        reason: "Breaks the date helpers",
        external_url: "https://github.com/acme/web/issues/7",
      },
    ]);
    await expect
      .poll(() => updates.requests)
      .toEqual(["?tab=eligible", "?tab=eligible"]);
  });

  test("a date hold needs its date and holds one project by default", async ({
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
    await dialog.getByRole("radio", { name: "A date" }).click();
    await dialog.getByLabel("Reason").fill("Waiting for the router rewrite");
    await dialog.getByRole("button", { name: "Place hold" }).click();
    await expect(dialog.getByText("Pick the date the hold ends")).toBeVisible();

    await dialog.getByLabel("End date").fill("2027-02-01");
    await dialog.getByRole("button", { name: "Place hold" }).click();

    await expect(dialog).toBeHidden();
    expect(updates.placed).toHaveLength(1);
    expect(updates.placed[0]).toMatchObject({
      package: "express",
      project_id: "proj-1",
      held_version: "5.1.0",
      bound_kind: "date",
      reason: "Waiting for the router rewrite",
    });
    expect(new Date(updates.placed[0]!["bound_date"] as string).getDate()).toBe(
      1,
    );
  });

  test("the Held tab shows each hold with who placed it, when, why and its bound", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();

    await page.getByRole("tab", { name: "Held" }).click();

    await expect(updates.heldRows()).toHaveCount(2);
    const express = updates.heldRows().filter({ hasText: "express" });
    await expect(express).toContainText("Our middleware breaks on Express 5");
    await expect(express).toContainText(
      "In api-gateway. Until a version after 5.1.0 is published. Placed by Jane Doe on Nov 29, 2026.",
    );
    await expect(
      express.getByRole("link", {
        name: "https://github.com/acme/api/issues/12",
      }),
    ).toHaveAttribute("href", "https://github.com/acme/api/issues/12");
    const axios = updates.heldRows().filter({ hasText: "axios" });
    await expect(axios).toContainText("In every project. Until Jan 15, 2027.");
    expect(updates.requests).toContain("?tab=held");
    await expectNoAxeViolations(page);

    // A held row opens its sheet too, and Escape returns focus to it.
    await express.getByText("Our middleware breaks on Express 5").click();
    const sheet = updates.sheet("express");
    await expect(
      sheet.getByRole("heading", { name: "api-gateway" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      express.getByRole("button", { name: "express", exact: true }),
    ).toBeFocused();
  });

  test("lifting a hold removes it from the Held tab", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await page.getByRole("tab", { name: "Held" }).click();
    await expect(updates.heldRows()).toHaveCount(2);

    await page
      .getByRole("button", { name: "Lift hold on express 5.1.0" })
      .click();

    await expect(updates.heldRows()).toHaveCount(1);
    await expect(updates.heldRows()).toContainText("axios");
    await expect(
      page.getByText("The hold on express 5.1.0 is lifted"),
    ).toBeVisible();
    expect(updates.lifted).toEqual(["hold-1"]);
  });

  test("says when nothing is held", async ({ page }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn({ held: [] });
    await updates.goto();

    await page.getByRole("tab", { name: "Held" }).click();

    await expect(page.getByText("No held updates")).toBeVisible();
  });
});

describeOnAPhone("On a phone", () => {
  test("the Held tab and the hold dialog do not scroll sideways", async ({
    page,
  }) => {
    const updates = new UpdatesPage(page);
    await updates.signIn();
    await updates.goto();
    await page.getByRole("tab", { name: "Held" }).click();
    await expect(updates.heldRows()).toHaveCount(2);
    await expectPageSweep(page);

    await page.getByRole("tab", { name: "Eligible" }).click();
    await updates
      .row("lodash")
      .getByRole("button", { name: "Hold lodash 4.17.21" })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectPageSweep(page);
  });
});
