import { expect, type Page, test } from "@playwright/test";

import aiScanConsentText from "./contracts/ai-scan-consent-text.json" with { type: "json" };
import aiScanEndpointList from "./contracts/ai-scan-endpoint-list.json" with { type: "json" };
import aiScanEndpointListHosted from "./contracts/ai-scan-endpoint-list-hosted.json" with { type: "json" };
import aiScanEndpointPreflight from "./contracts/ai-scan-endpoint-preflight.json" with { type: "json" };
import analysis from "./contracts/analysis.json" with { type: "json" };
import authUser from "./contracts/auth-user.json" with { type: "json" };
import availableUpdates from "./contracts/available-updates.json" with { type: "json" };
import availableUpdatesGroup from "./contracts/available-updates-group.json" with { type: "json" };
import availableUpdatesTooNew from "./contracts/available-updates-too-new.json" with { type: "json" };
import exceptionListContract from "./contracts/exception-list.json" with { type: "json" };
import heldGroupUpdates from "./contracts/held-group-updates.json" with { type: "json" };
import heldUpdates from "./contracts/held-updates.json" with { type: "json" };
import licensePolicy from "./contracts/license-policy.json" with { type: "json" };
import licensePolicyList from "./contracts/license-policy-list.json" with { type: "json" };
import members from "./contracts/members.json" with { type: "json" };
import orgVulnerability from "./contracts/org-vulnerability.json" with { type: "json" };
import orgVulnerabilityFreshness from "./contracts/org-vulnerability-freshness.json" with { type: "json" };
import organizationList from "./contracts/organization-list.json" with { type: "json" };
import organizationTokenCreated from "./contracts/organization-token-created.json" with { type: "json" };
import organizationTokenList from "./contracts/organization-token-list.json" with { type: "json" };
import project from "./contracts/project.json" with { type: "json" };
import projectList from "./contracts/project-list.json" with { type: "json" };
import projectTickets from "./contracts/project-tickets.json" with { type: "json" };
import ticketDetail from "./contracts/ticket-detail.json" with { type: "json" };
import updateGroupSuggestions from "./contracts/update-group-suggestions.json" with { type: "json" };
import updateGroups from "./contracts/update-groups.json" with { type: "json" };
import { shapeDiff } from "./helpers/shape.mjs";
import {
  aiScanEndpoint,
  anthropicEndpoint,
  consentText,
  endpointList,
  preflightResult,
} from "./pages/ai-scan-endpoints.page.mjs";
import { AnalysesPage } from "./pages/analyses.page.mjs";
import { exceptionList, exceptionRow } from "./pages/org-exceptions.page.mjs";
import { OrgMembersPage } from "./pages/org-members.page.mjs";
import { OrgPoliciesPage } from "./pages/org-policies.page.mjs";
import {
  OrgSettingsPage,
  sampleSuggestions,
} from "./pages/org-settings.page.mjs";
import {
  createdToken,
  tokenList,
  tokenSummary,
} from "./pages/org-tokens.page.mjs";
import {
  notYetChecked,
  OrgVulnerabilityPage,
  VULNERABILITY,
} from "./pages/org-vulnerability.page.mjs";
import {
  ANALYSIS,
  PROJECT,
  ResultsStatusPage,
} from "./pages/results-status.page.mjs";
import { ShellPage } from "./pages/shell.page.mjs";
import { ticket, TicketsPage } from "./pages/tickets.page.mjs";
import {
  sampleGroupHeld,
  sampleGroupUpdates,
  UpdatesPage,
} from "./pages/updates.page.mjs";
import { VulnerabilitiesPage } from "./pages/vulnerabilities.page.mjs";

// Proves the shape check reports drift, on inline values only.
test.describe("Shape check", () => {
  test("passes when the fixture has the captured shape", () => {
    expect(
      shapeDiff(
        { data: [{ id: "a", tags: [], owner: { name: "n" } }], total: 1 },
        { data: [{ id: "b", tags: ["x"], owner: { name: "m" } }], total: 9 },
      ),
    ).toEqual([]);
  });

  test("reports a key the API does not return", () => {
    expect(shapeDiff({ id: "a", role: 0 }, { id: "b" })).toEqual([
      "$.role: fixture has it, the API does not return it",
    ]);
  });

  test("reports a key the API returns that the fixture lacks", () => {
    expect(shapeDiff({ id: "a" }, { id: "b", user: { id: "u" } })).toEqual([
      "$.user: the API returns it, the fixture lacks it",
    ]);
  });

  test("reports a different type", () => {
    expect(shapeDiff({ role: "admin" }, { role: 0 })).toEqual([
      "$.role: fixture is string, the API returns number",
    ]);
  });

  test("checks every fixture array item against the API items", () => {
    expect(
      shapeDiff(
        { data: [{ id: "a" }, { id: "b", name: "x" }] },
        { data: [{ id: "c" }] },
      ),
    ).toEqual(["$.data[1].name: fixture has it, the API does not return it"]);
  });

  test("reports a value where the API returned null, and the reverse", () => {
    expect(
      shapeDiff({ avatar: "a.png", ttl: null }, { avatar: null, ttl: "t" }),
    ).toEqual([
      "$.avatar: fixture is string, the API returns null",
      "$.ttl: fixture is null, the API returns string",
    ]);
  });

  test("passes when both are null", () => {
    expect(shapeDiff({ avatar: null }, { avatar: null })).toEqual([]);
  });

  test("reports fixture items the API returned none of", () => {
    expect(shapeDiff({ links: [{ url: "u" }] }, { links: [] })).toEqual([
      "$.links: the API returned an empty array, so its items are unchecked",
    ]);
  });

  test("checks only the type of a record's value", () => {
    const rules = { records: ["$.config"] };
    expect(
      shapeDiff({ config: {} }, { config: { branch: "x" } }, rules),
    ).toEqual([]);
    expect(shapeDiff({ config: [] }, { config: {} }, rules)).toEqual([
      "$.config: fixture is array, the API returns object",
    ]);
  });

  test("accepts null or no items only at the paths a contract lists", () => {
    const allowed = { nullable: ["$.data[].avatar", "$.data[].links"] };
    expect(
      shapeDiff(
        { data: [{ avatar: null, links: [{ url: "u" }] }] },
        { data: [{ avatar: "a.png", links: [] }] },
        allowed,
      ),
    ).toEqual([]);
    expect(
      shapeDiff(
        { data: [{ avatar: 1, links: [] }] },
        { data: [{ avatar: "a.png", links: [] }] },
        allowed,
      ),
    ).toEqual(["$.data[0].avatar: fixture is number, the API returns string"]);
  });
});

/** Fetches a path from a blank page, so the page object's mocks answer it. */
async function served(page: Page, path: string): Promise<unknown> {
  await page.route("http://contract.test/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<html></html>" }),
  );
  await page.goto("http://contract.test/");
  return page.evaluate(async (p) => (await fetch(p)).json(), path);
}

// Each fixture a page object serves must have the shape of a response captured
// from the real API. Recapture with `node e2e/contracts/capture.mts`.
const contracts = [
  {
    name: "signed-in user",
    capture: authUser,
    path: "/api/auth/user",
    signIn: (page: Page) => new ShellPage(page).signIn(),
  },
  {
    name: "organization list",
    capture: organizationList,
    path: "/api/org?page=0&entries_per_page=50",
    signIn: (page: Page) => new ShellPage(page).signIn(),
  },
  {
    name: "organization list (organisations page)",
    capture: organizationList,
    path: "/api/org?page=0&entries_per_page=100",
    signIn: (page: Page) => new OrgSettingsPage(page).signIn(),
  },
  {
    name: "members list",
    capture: members,
    path: "/api/org/org-123/members?page=0&entries_per_page=50",
    signIn: (page: Page) => new OrgMembersPage(page).signIn(),
  },
  {
    name: "single license policy",
    capture: licensePolicy,
    path: "/api/org/org-123/policies/license_policy/lp-1",
    signIn: (page: Page) => new OrgPoliciesPage(page).signIn(),
  },
  {
    name: "ticket detail",
    capture: ticketDetail,
    path: "/api/org/org-123/tickets/t-1",
    signIn: (page: Page) => new TicketsPage(page).signIn(),
    // Set only for some tickets. No dev ticket has external links (they need
    // a ClickUp sync), so their items stay unchecked.
    rules: {
      nullable: [
        "$.data.external_status",
        "$.data.recommended_version",
        "$.data.resolved_on",
      ],
    },
  },
  {
    name: "project tickets",
    capture: projectTickets,
    path: "/api/org/org-123/projects/proj-1/tickets?page=0&entries_per_page=100",
    signIn: (page: Page) =>
      new VulnerabilitiesPage(page).signIn({
        tickets: [ticket("t-9", "CVE-2024-0002: express")],
      }),
  },
  {
    name: "license policy list",
    capture: licensePolicyList,
    path: "/api/org/org-123/policies/license_policy?page=0&entries_per_page=100",
    signIn: async (page: Page) => {
      await new AnalysesPage(page).signIn();
    },
  },
  {
    name: "single analysis",
    capture: analysis,
    path: `/api/org/org-123/projects/${PROJECT}/analyses/${ANALYSIS}`,
    signIn: (page: Page) => new ResultsStatusPage(page).signIn(),
    drift: undefined,
    // A step has no result until it ends, and its config is the plugin's own.
    rules: {
      nullable: ["$.data.steps[][].Result"],
      records: ["$.data.steps[][].Config"],
    },
  },
  {
    name: "organisation vulnerability",
    capture: orgVulnerability,
    path: `/api/org/org-123/vulnerabilities/${VULNERABILITY}`,
    signIn: (page: Page) => new OrgVulnerabilityPage(page).signIn(),
    // Only some instances have an open ticket, and no dev vulnerability is
    // in the KEV catalog.
    rules: {
      nullable: [
        "$.data.projects[].instances[].ticket",
        "$.data.projects[].instances[].exception",
        "$.data.details.known_exploited",
      ],
    },
  },
  {
    name: "projects not yet checked",
    capture: orgVulnerabilityFreshness,
    path: `/api/org/org-123/vulnerabilities/${VULNERABILITY}/freshness`,
    signIn: (page: Page) =>
      new OrgVulnerabilityPage(page).signIn({ notYetChecked: [notYetChecked] }),
    // Every dev project was analysed after its vulnerabilities were published.
    rules: { nullable: ["$.data.projects"] },
  },
  {
    name: "project",
    capture: project,
    path: "/api/org/org-123/projects/proj-1",
    signIn: (page: Page) => new UpdatesPage(page).signIn(),
  },
  {
    name: "project list for the Updates filter",
    capture: projectList,
    path: "/api/org/org-123/projects?page=0&entries_per_page=100",
    signIn: (page: Page) => new UpdatesPage(page).signIn(),
  },
  {
    name: "available updates",
    capture: availableUpdates,
    path: "/api/org/org-123/updates?tab=eligible",
    signIn: (page: Page) => new UpdatesPage(page).signIn(),
    // Set only when the SBOM names no known package manager, or for pnpm overrides.
    rules: {
      nullable: [
        "$.data.rows[].projects[].workspaces[].command",
        "$.data.rows[].projects[].workspaces[].manifest_edit",
        // Null without a known forge or homepage, or when no vulnerability is resolved.
        "$.data.rows[].members[].changelog_url",
        "$.data.rows[].members[].source_changes",
        "$.data.rows[].members[].published_changes_command",
        "$.data.rows[].resolved_vulnerability_id",
        // Set only when a newer version above the target is still too new.
        "$.data.rows[].too_new_note",
        // Null when nothing is too new.
        "$.data.too_new_eligible_on",
      ],
    },
  },
  {
    name: "too-new updates",
    capture: availableUpdatesTooNew,
    path: "/api/org/org-123/updates?tab=too_new",
    signIn: (page: Page) => new UpdatesPage(page).signIn(),
    rules: {
      nullable: [
        "$.data.rows[].projects[].workspaces[].command",
        "$.data.rows[].projects[].workspaces[].manifest_edit",
        "$.data.rows[].members[].changelog_url",
        "$.data.rows[].members[].source_changes",
        "$.data.rows[].members[].published_changes_command",
        "$.data.rows[].resolved_vulnerability_id",
        "$.data.rows[].too_new_note",
        "$.data.too_new_eligible_on",
      ],
    },
  },
  {
    name: "held updates",
    capture: heldUpdates,
    path: "/api/org/org-123/updates?tab=held",
    signIn: (page: Page) => new UpdatesPage(page).signIn(),
    // A hold on every project has no project, and only date holds have a date.
    rules: {
      nullable: [
        "$.data.rows[].projects[].workspaces[].command",
        "$.data.rows[].projects[].workspaces[].manifest_edit",
        "$.data.rows[].members[].changelog_url",
        "$.data.rows[].members[].source_changes",
        "$.data.rows[].members[].published_changes_command",
        "$.data.rows[].members[].new_dependencies",
        "$.data.rows[].resolved_vulnerability_id",
        "$.data.rows[].too_new_note",
        "$.data.too_new_eligible_on",
        "$.data.rows[].hold.project_id",
        "$.data.rows[].hold.project_name",
        "$.data.rows[].hold.bound_date",
        "$.data.rows[].hold.external_url",
        "$.data.rows[].hold.created_by_name",
      ],
    },
  },
  {
    name: "update group row",
    capture: availableUpdatesGroup,
    path: "/api/org/org-123/updates?tab=eligible",
    signIn: (page: Page) =>
      new UpdatesPage(page).signIn({ rows: sampleGroupUpdates }),
    rules: {
      nullable: [
        "$.data.rows[].projects[].workspaces[].command",
        "$.data.rows[].projects[].workspaces[].manifest_edit",
        "$.data.rows[].members[].changelog_url",
        "$.data.rows[].members[].source_changes",
        "$.data.rows[].members[].published_changes_command",
        "$.data.rows[].resolved_vulnerability_id",
        "$.data.rows[].too_new_note",
        "$.data.too_new_eligible_on",
      ],
    },
  },
  {
    name: "held update group row",
    capture: heldGroupUpdates,
    path: "/api/org/org-123/updates?tab=held",
    signIn: (page: Page) =>
      new UpdatesPage(page).signIn({ held: sampleGroupHeld }),
    // A group hold names no package and has a held version per member.
    rules: {
      nullable: [
        "$.data.rows[].projects[].workspaces[].command",
        "$.data.rows[].projects[].workspaces[].manifest_edit",
        "$.data.rows[].members[].changelog_url",
        "$.data.rows[].members[].source_changes",
        "$.data.rows[].members[].published_changes_command",
        "$.data.rows[].resolved_vulnerability_id",
        "$.data.rows[].too_new_note",
        "$.data.too_new_eligible_on",
        "$.data.rows[].hold.project_id",
        "$.data.rows[].hold.project_name",
        "$.data.rows[].hold.bound_date",
        "$.data.rows[].hold.external_url",
        "$.data.rows[].hold.created_by_name",
      ],
    },
  },
  {
    name: "update groups",
    capture: updateGroups,
    path: "/api/org/org-123/updates/groups",
    signIn: (page: Page) => new OrgSettingsPage(page).signIn(),
    rules: { nullable: ["$.data[].created_by_name"] },
  },
  {
    name: "update group suggestions",
    capture: updateGroupSuggestions,
    path: "/api/org/org-123/updates/groups/suggestions",
    signIn: (page: Page) =>
      new OrgSettingsPage(page).signIn({ suggestions: sampleSuggestions }),
  },
];

test.describe("Fixture contracts", () => {
  for (const contract of contracts) {
    test(`${contract.name} fixture matches ${contract.capture.endpoint}`, async ({
      page,
    }) => {
      // Known drift: remove this line once the linked ticket aligns the fixture.
      test.fail(
        !!contract.drift,
        `Fixture drift, fixed by CodeClarityCE/codeclarity-dev${contract.drift}`,
      );
      await contract.signIn(page);
      const fixture = await served(page, contract.path);
      expect(
        shapeDiff(fixture, contract.capture.response, contract.rules),
      ).toEqual([]);
    });
  }
});

// A POST answer, so the fixture is compared directly rather than fetched.
test("created organization token fixture matches POST /org/:org/tokens", () => {
  const fixture = createdToken({
    name: "ci-pipeline",
    scope: "analyze",
    expires_on: "2026-12-13T12:00:00.000Z",
  });
  expect(shapeDiff(fixture, organizationTokenCreated.response)).toEqual([]);
});

test("organization token list fixture matches GET /org/:org/tokens", () => {
  const fixture = tokenList([tokenSummary()]);
  expect(shapeDiff(fixture, organizationTokenList.response)).toEqual([]);
});

test("exception list fixture matches GET /org/:org/exceptions", () => {
  const fixture = exceptionList([exceptionRow()]);
  const nullable = [
    "project_id",
    "project_name",
    "package",
    "ecosystem",
    "version",
    "justification",
    "external_url",
    "expires_on",
    "created_by_name",
    "ended_on",
    "end_reason",
    "ended_by_name",
  ].map((key) => `$.data[].${key}`);
  expect(
    shapeDiff(fixture, exceptionListContract.response, { nullable }),
  ).toEqual([]);
});

// Hand-written contracts (no capture yet), compared directly.
test("AI scan endpoint list fixture matches GET /org/:org/ai_scan_endpoints", () => {
  const fixture = endpointList([aiScanEndpoint()]);
  expect(
    shapeDiff(fixture, aiScanEndpointList.response, {
      nullable: ["$.data[].status_error"],
    }),
  ).toEqual([]);
});

test("AI scan endpoint preflight fixture matches POST .../verify", () => {
  const fixture = { data: preflightResult() };
  expect(
    shapeDiff(fixture, aiScanEndpointPreflight.response, {
      nullable: ["$.data.error"],
    }),
  ).toEqual([]);
});

test("hosted AI scan endpoint fixture matches GET /org/:org/ai_scan_endpoints", () => {
  const fixture = endpointList([anthropicEndpoint({ status: "unchecked" })]);
  expect(
    shapeDiff(fixture, aiScanEndpointListHosted.response, {
      nullable: [
        "$.data[].status_error",
        "$.data[].context_length",
        "$.data[].consent.withdrawn_on",
        "$.data[].consent.withdrawn_by",
      ],
    }),
  ).toEqual([]);
});

test("consent text fixture matches GET .../consent_text", () => {
  expect(
    shapeDiff({ data: consentText() }, aiScanConsentText.response),
  ).toEqual([]);
});
