import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "./helpers/a11y.mjs";
import { expectPageSweep } from "./helpers/page-sweep.mjs";
import { describeOnAPhone } from "./helpers/phone.mjs";
import {
  exceptionRow,
  OrgExceptionsPage,
} from "./pages/org-exceptions.page.mjs";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
});

const notAffected = exceptionRow();
const acceptedRisk = exceptionRow({
  id: "exc-2",
  project_id: "proj-1",
  vulnerability_id: "GHSA-952p-6rrq-rcjv",
  package: "qs",
  version: null,
  kind: "accepted_risk",
  justification: null,
  statement: "Replaced next quarter.",
  external_url: null,
  expires_on: "2026-12-01T00:00:00.000Z",
  matched_instance_count: 1,
});
const everywhere = exceptionRow({
  id: "exc-3",
  project_id: null,
  project_name: null,
  vulnerability_id: "CVE-2023-0001",
  package: null,
  version: null,
  kind: "false_positive",
  justification: null,
  statement: "Disputed CVE.",
  external_url: null,
  created_by_name: null,
  matched_instance_count: 0,
});
const revoked = exceptionRow({
  id: "exc-4",
  vulnerability_id: "CVE-2022-9999",
  ended_on: "2026-11-01T10:00:00.000Z",
  end_reason: "revoked",
  ended_by_name: "Jane Admin",
});
const expired = exceptionRow({
  id: "exc-5",
  vulnerability_id: "CVE-2021-1234",
  kind: "false_positive",
  justification: null,
  expires_on: "2026-11-10T00:00:00.000Z",
  ended_on: "2026-11-10T00:00:00.000Z",
  end_reason: "expired",
});
const all = [notAffected, acceptedRisk, everywhere, revoked, expired];

test.describe("Exceptions page", () => {
  test("a security lead reviews every active exception with its decision, author and matches", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();

    await expect(exceptions.heading).toHaveText("Exceptions");
    await expect(exceptions.tab("Active")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(exceptions.list.getByRole("row")).toHaveCount(4);

    const row = exceptions.row("CVE-2024-4067");
    await expect(row).toContainText("micromatch 4.0.5");
    await expect(row).toContainText("web-frontend");
    await expect(row).toContainText("Not affected");
    await expect(row).toContainText("Vulnerable code not in execute path");
    await expect(row).toContainText("We never pass user input to micromatch.");
    await expect(row.getByRole("link", { name: "Issue" })).toHaveAttribute(
      "href",
      "https://issues.example.com/42",
    );
    await expect(row).toContainText("Never expires");
    await expect(row).toContainText("John Doe");
    await expect(row).toContainText("Oct 1, 2026");
    await expect(row).toContainText("Updated Oct 2, 2026");
    await expect(row).toContainText("2 instances");

    await expect(exceptions.row("GHSA-952p-6rrq-rcjv")).toContainText(
      "Accepted risk",
    );
    await expect(exceptions.row("GHSA-952p-6rrq-rcjv")).toContainText(
      "Expires Dec 1, 2026",
    );
    await expect(exceptions.row("CVE-2023-0001")).toContainText(
      "Every project",
    );
    await expect(exceptions.row("CVE-2023-0001")).toContainText(
      "Deleted account",
    );
    await expect(exceptions.row("CVE-2023-0001")).toContainText("0 instances");
    await expectNoAxeViolations(page);
    await expectPageSweep(page);
  });

  test("the ended tab shows revoked and expired exceptions with when, why and by whom", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();

    await exceptions.tab("Ended").click();

    await expect(exceptions.list.getByRole("row")).toHaveCount(3);
    expect(exceptions.lastQuery.get("state")).toBe("ended");
    await expect(exceptions.row("CVE-2022-9999")).toContainText(
      "Revoked by Jane Admin on Nov 1, 2026",
    );
    await expect(exceptions.row("CVE-2021-1234")).toContainText(
      "Expired on Nov 10, 2026",
    );
    await expect(
      exceptions.list.getByRole("button", { name: /^(Edit|Revoke)/ }),
    ).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("filters by kind, project, expiry, vulnerability and package", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();
    await expect(exceptions.list.getByRole("row")).toHaveCount(4);

    await page
      .getByLabel("Kind", { exact: true })
      .selectOption({ label: "Accepted risk" });
    await expect(exceptions.list.getByRole("row")).toHaveCount(2);
    expect(exceptions.lastQuery.get("kind")).toBe("accepted_risk");
    await page
      .getByLabel("Kind", { exact: true })
      .selectOption({ label: "All kinds" });

    await page
      .getByLabel("Project", { exact: true })
      .selectOption({ label: "web-frontend" });
    await expect.poll(() => exceptions.lastQuery.get("project")).toBe("proj-1");
    await page
      .getByLabel("Project", { exact: true })
      .selectOption({ label: "All projects" });

    await page.getByLabel("Expiring within 30 days", { exact: true }).check();
    await expect(exceptions.list.getByRole("row")).toHaveCount(2);
    expect(exceptions.lastQuery.get("expiring_within_days")).toBe("30");
    await page.getByLabel("Expiring within 30 days", { exact: true }).uncheck();

    // Typed filters wait for a pause in typing, so wait for their request.
    await page.getByLabel("Vulnerability", { exact: true }).fill("cve-2024");
    await expect
      .poll(() => exceptions.lastQuery.get("vulnerability_id"))
      .toBe("cve-2024");
    await expect(exceptions.list.getByRole("row")).toHaveCount(2);
    await page.getByLabel("Vulnerability", { exact: true }).fill("");
    await expect
      .poll(() => exceptions.lastQuery.has("vulnerability_id"))
      .toBe(false);

    await page.getByLabel("Package", { exact: true }).fill("qs");
    await expect.poll(() => exceptions.lastQuery.get("package")).toBe("qs");
    await expect(exceptions.list.getByRole("row")).toHaveCount(2);

    await page.getByLabel("Package", { exact: true }).fill("nothing");
    await expect(page.getByText("No exceptions match.")).toBeVisible();
  });

  test("pages through a long list like the vulnerability list", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({
      exceptions: Array.from({ length: 25 }, (_, i) =>
        exceptionRow({
          id: `exc-${i}`,
          vulnerability_id: `CVE-2024-${1000 + i}`,
        }),
      ),
    });
    await exceptions.goto();
    await expect(exceptions.list.getByRole("row")).toHaveCount(21);
    await expect(page.getByText("Showing 1 to 20 of 25")).toBeVisible();

    await page.getByRole("button", { name: "Page 2" }).click();

    await expect(exceptions.list.getByRole("row")).toHaveCount(6);
    expect(exceptions.lastQuery.get("page")).toBe("1");
  });

  test("an admin edits the statement, link and expiry of an accepted risk, within 365 days", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();

    await exceptions
      .row("GHSA-952p-6rrq-rcjv")
      .getByRole("button", { name: "Edit" })
      .click();
    const dialog = exceptions.editDialog;
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Statement")).toHaveValue(
      "Replaced next quarter.",
    );
    await expect(dialog.getByLabel("Expires on")).toHaveValue("2026-12-01");
    await expect(dialog.getByLabel("Expires on")).toHaveAttribute(
      "max",
      "2027-11-13",
    );
    await expectNoAxeViolations(page);

    await dialog.getByLabel("Statement").fill("");
    await dialog.getByLabel("Expires on").fill("");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("A statement is required")).toBeVisible();
    await expect(
      dialog.getByText("An accepted risk needs an expiry"),
    ).toBeVisible();
    await dialog.getByLabel("Expires on").fill("2027-12-01");
    await expect(
      dialog.getByText("At most 365 days ahead for an accepted risk"),
    ).toBeVisible();
    expect(exceptions.edits).toEqual([]);

    await dialog.getByLabel("Statement").fill("  Replaced in Q2.  ");
    await dialog.getByLabel("Issue link").fill("https://issues.example.com/9");
    await dialog.getByLabel("Expires on").fill("2027-03-01");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect(dialog).toBeHidden();
    expect(exceptions.edits).toEqual([
      {
        id: "exc-2",
        body: {
          statement: "Replaced in Q2.",
          external_url: "https://issues.example.com/9",
          expires_on: "2027-03-01T00:00:00.000Z",
        },
      },
    ]);
    await expect(exceptions.row("GHSA-952p-6rrq-rcjv")).toContainText(
      "Replaced in Q2.",
    );
  });

  test.describe("west of UTC, late in the evening", () => {
    test.use({ timezoneId: "America/Los_Angeles" });

    test("the latest date an accepted risk allows is one the API accepts", async ({
      page,
    }) => {
      // 18:00 in Los Angeles is already the next day in UTC.
      const now = new Date("2026-11-14T02:00:00Z");
      const exceptions = new OrgExceptionsPage(page);
      await exceptions.signIn({ exceptions: all, now });
      await exceptions.goto();
      await exceptions
        .row("GHSA-952p-6rrq-rcjv")
        .getByRole("button", { name: "Edit" })
        .click();
      const expires = exceptions.editDialog.getByLabel("Expires on");
      const latest = await expires.getAttribute("max");
      await expires.fill(latest!);
      await exceptions.editDialog.getByRole("button", { name: "Save" }).click();

      await expect(exceptions.editDialog).toBeHidden();
      const sent = String(exceptions.edits[0]?.body.expires_on);
      expect(sent).toBe(`${latest}T00:00:00.000Z`);
      expect(Date.parse(sent)).toBeLessThanOrEqual(
        now.getTime() + 365 * 24 * 60 * 60 * 1000,
      );
    });
  });

  test("clearing the link and expiry of a not-affected exception sends nulls", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({
      exceptions: [{ ...notAffected, expires_on: "2027-01-01T00:00:00.000Z" }],
    });
    await exceptions.goto();
    await exceptions
      .row("CVE-2024-4067")
      .getByRole("button", { name: "Edit" })
      .click();

    await exceptions.editDialog.getByLabel("Issue link").fill("");
    await exceptions.editDialog.getByLabel("Expires on").fill("");
    await exceptions.editDialog.getByRole("button", { name: "Save" }).click();

    await expect(exceptions.editDialog).toBeHidden();
    expect(exceptions.edits).toEqual([
      {
        id: "exc-1",
        body: {
          statement: "We never pass user input to micromatch.",
          external_url: null,
          expires_on: null,
        },
      },
    ]);
  });

  test("revoking asks first, then moves the exception to the ended tab", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();

    await exceptions
      .row("CVE-2024-4067")
      .getByRole("button", { name: "Revoke" })
      .click();
    await expect(exceptions.revokeDialog).toContainText(
      "Its matching instances come back",
    );
    await expectNoAxeViolations(page);
    await exceptions.revokeDialog
      .getByRole("button", { name: "Revoke exception" })
      .click();

    await expect(exceptions.revokeDialog).toBeHidden();
    expect(exceptions.revoked).toEqual(["exc-1"]);
    await expect(exceptions.row("CVE-2024-4067")).toHaveCount(0);
    await exceptions.tab("Ended").click();
    await expect(exceptions.row("CVE-2024-4067")).toContainText(
      "Revoked by John Doe on Nov 13, 2026",
    );
  });

  test("a member may edit and revoke only project not-affected and false-positive exceptions", async ({
    page,
  }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all, role: 3 });
    await exceptions.goto();

    await expect(
      exceptions.row("CVE-2024-4067").getByRole("button"),
    ).toHaveText(["Edit", "Revoke"]);
    await expect(
      exceptions.row("GHSA-952p-6rrq-rcjv").getByRole("button"),
    ).toHaveCount(0);
    await expect(
      exceptions.row("CVE-2023-0001").getByRole("button"),
    ).toHaveCount(0);
  });
});

describeOnAPhone("On a phone", () => {
  test("the exceptions page fits", async ({ page }) => {
    const exceptions = new OrgExceptionsPage(page);
    await exceptions.signIn({ exceptions: all });
    await exceptions.goto();
    await expect(exceptions.heading).toHaveText("Exceptions");
    await expect(exceptions.row("CVE-2024-4067")).toHaveCount(1);
    await expectPageSweep(page);
  });
});
