import { type Locator, type Page } from "@playwright/test";

import { projectList, updateProjects } from "./project-fixtures.mjs";
import { ShellPage } from "./shell.page.mjs";

const ORG = "org-123";

// The rows as the API answers them for one project: that project's share of each row.
function rowsOfProject(rows: unknown[], projectId: string): unknown[] {
  return (rows as { projects: { project_id: string }[] }[]).flatMap((row) => {
    const own = row.projects.filter((p) => p.project_id === projectId);
    return own.length > 0
      ? [{ ...row, projects: own, project_count: own.length }]
      : [];
  });
}

/** One workspace's share of a row, as the list endpoint returns it. */
export function updateWorkspace(
  workspace: string,
  change: "lockfile" | "manifest",
  command: string | null,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    workspace,
    resolved_version: "4.17.15",
    constraint: change === "lockfile" ? "^4.17.0" : "4.17.15",
    dev: false,
    change,
    command,
    manifest_edit: null,
    ...overrides,
  };
}

/** One project of a row with its workspaces. */
export function updateProject(
  id: string,
  name: string,
  workspaces: Record<string, unknown>[],
  overrides: { stale?: boolean } = {},
): Record<string, unknown> {
  return {
    project_id: id,
    project_name: name,
    workspaces,
    stale: overrides.stale ?? false,
  };
}

// Names the package on each workspace that does not name one.
function withPackage(
  projects: Record<string, unknown>[],
  pkg: string,
): Record<string, unknown>[] {
  return projects.map((project) => ({
    ...project,
    workspaces: (project["workspaces"] as Record<string, unknown>[]).map(
      (ws) => ({ package: pkg, ...ws }),
    ),
  }));
}

/** A member's compare link to its source changes, as the API builds it. */
export interface SourceChanges {
  url: string;
  host: "github" | "gitlab";
  built_from: "commits" | "tags";
}

// The npm diff command for a member, as the API writes it; null outside npm.
function publishedChangesCommand(
  ecosystem: string,
  pkg: string,
  from: string,
  to: string,
): string | null {
  return ecosystem === "npm"
    ? `npm diff --diff=${pkg}@${from} --diff=${pkg}@${to}`
    : null;
}

/** One member of a group row: a package with its versions. */
interface GroupMember {
  package: string;
  resolved: string;
  target: string;
  jump?: "major" | "minor" | "patch";
  source_changes?: SourceChanges | null;
}

/** An update group row of the Updates list: one row for its members' targets of one kind. */
function groupUpdate(
  groupId: string,
  name: string,
  members: GroupMember[],
  projects: Record<string, unknown>[],
  overrides: {
    target_kind?: "same_major" | "latest";
    eligible_on?: string;
    impact?: "low" | "review" | "high";
    impact_reasons?: string[];
  } = {},
): Record<string, unknown> {
  const kind = overrides.target_kind ?? "same_major";
  return {
    key: `group:${groupId}:npm:${kind}:${members.map((m) => `npm/${m.package}@${m.target}`).join(",")}`,
    kind: "group",
    update_group_id: groupId,
    update_group_name: name,
    target_kind: kind,
    members: members.map((m) => ({
      package: m.package,
      ecosystem: "npm",
      resolved_versions: [m.resolved],
      target_version: m.target,
      published_on: "2026-11-20T09:00:00.000Z",
      jump: m.jump ?? "minor",
      changelog_url: null,
      source_changes: m.source_changes ?? null,
      published_changes_command: publishedChangesCommand(
        "npm",
        m.package,
        m.resolved,
        m.target,
      ),
      new_dependencies: [],
    })),
    eligible_on: overrides.eligible_on ?? "2026-11-27T09:00:00.000Z",
    impact: overrides.impact ?? "low",
    impact_reasons: overrides.impact_reasons ?? ["dev_only"],
    resolved_vulnerability_count: 0,
    resolved_vulnerability_id: null,
    too_new_note: null,
    project_count: projects.length,
    projects,
    is_new: false,
    done_count: 0,
    total_count: projects.length,
    hold: null,
  };
}

/** A package row of the Updates list, with readable defaults. */
export function availableUpdate(
  pkg: string,
  target: string,
  projects: Record<string, unknown>[],
  overrides: {
    target_kind?: "same_major" | "latest";
    resolved_versions?: string[];
    ecosystem?: "npm" | "packagist";
    jump?: "major" | "minor" | "patch";
    eligible_on?: string;
    impact?: "low" | "review" | "high";
    impact_reasons?: string[];
    new_dependencies?: string[];
    changelog_url?: string | null;
    source_changes?: SourceChanges | null;
    resolved_vulnerability_count?: number;
    resolved_vulnerability_id?: string | null;
    too_new_note?: { version: string; eligible_on: string } | null;
    is_new?: boolean;
    done_count?: number;
    total_count?: number;
  } = {},
): Record<string, unknown> {
  const kind = overrides.target_kind ?? "same_major";
  const ecosystem = overrides.ecosystem ?? "npm";
  const resolved = overrides.resolved_versions ?? ["4.17.15"];
  return {
    key: `package:${ecosystem}:${pkg}:${kind}:${target}`,
    kind: "package",
    update_group_id: null,
    update_group_name: null,
    target_kind: kind,
    members: [
      {
        package: pkg,
        ecosystem,
        resolved_versions: resolved,
        target_version: target,
        published_on: "2026-11-20T09:00:00.000Z",
        jump: overrides.jump ?? "patch",
        changelog_url: overrides.changelog_url ?? null,
        source_changes: overrides.source_changes ?? null,
        published_changes_command: publishedChangesCommand(
          ecosystem,
          pkg,
          resolved[0]!,
          target,
        ),
        new_dependencies: overrides.new_dependencies ?? [],
      },
    ],
    eligible_on: overrides.eligible_on ?? "2026-11-22T09:00:00.000Z",
    impact: overrides.impact ?? "low",
    impact_reasons: overrides.impact_reasons ?? ["patch_jump"],
    resolved_vulnerability_count: overrides.resolved_vulnerability_count ?? 0,
    resolved_vulnerability_id: overrides.resolved_vulnerability_id ?? null,
    too_new_note: overrides.too_new_note ?? null,
    project_count: projects.length,
    projects: withPackage(projects, pkg),
    is_new: overrides.is_new ?? false,
    done_count: overrides.done_count ?? 0,
    total_count:
      overrides.total_count ?? projects.length + (overrides.done_count ?? 0),
    hold: null,
  };
}

/** A hold as a held view row names it, with readable defaults. */
function updateHold(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "hold-1",
    project_id: "proj-1",
    project_name: "api-gateway",
    package: "express",
    ecosystem: "npm",
    update_group_id: null,
    update_group_name: null,
    held_version: "5.1.0",
    held_versions: null,
    bound_kind: "version",
    bound_date: null,
    reason: "Our middleware breaks on Express 5",
    external_url: "https://github.com/acme/api/issues/12",
    created_by_name: "Jane Doe",
    created_on: "2026-11-29T09:00:00.000Z",
    ...overrides,
  };
}

/** A row of the held view: an update with the hold that keeps it there. */
function heldUpdate(
  row: Record<string, unknown>,
  hold: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...row,
    key: `${String(row["key"])}:hold:${String(hold["id"])}`,
    hold,
  };
}

export const sampleUpdates = [
  availableUpdate(
    "lodash",
    "4.17.21",
    [
      updateProject("proj-1", "api-gateway", [
        updateWorkspace(".", "lockfile", "npm update lodash"),
      ]),
      updateProject("proj-2", "web-frontend", [
        updateWorkspace(".", "manifest", "npm install lodash@^4.17.21", {
          resolved_version: "4.17.19",
        }),
        updateWorkspace(
          "packages/ui",
          "lockfile",
          "npm update lodash --workspace packages/ui",
          { resolved_version: "4.17.19", dev: true },
        ),
      ]),
    ],
    {
      resolved_versions: ["4.17.15", "4.17.19"],
      eligible_on: "2026-11-28T09:00:00.000Z",
      changelog_url: "https://github.com/lodash/lodash/releases",
      source_changes: {
        url: "https://github.com/lodash/lodash/compare/2da024c3b4f9947a48517639de7560457cd4ec6c...f299b52f39486275a9e6483b60a410e06520c538",
        host: "github",
        built_from: "commits",
      },
      resolved_vulnerability_count: 2,
      resolved_vulnerability_id: "CVE-2021-23337",
      too_new_note: {
        version: "4.17.22",
        eligible_on: "2099-12-03T09:00:00.000Z",
      },
    },
  ),
  availableUpdate(
    "express",
    "5.1.0",
    [
      updateProject("proj-1", "api-gateway", [
        updateWorkspace(".", "manifest", "npm install express@^5.1.0", {
          resolved_version: "4.18.0",
          constraint: "^4.18.0",
        }),
      ]),
    ],
    {
      target_kind: "latest",
      resolved_versions: ["4.18.0"],
      jump: "major",
      eligible_on: "2026-11-25T09:00:00.000Z",
      impact: "high",
      impact_reasons: ["major_jump", "license_change"],
      changelog_url: "https://expressjs.com",
      source_changes: {
        url: "https://github.com/expressjs/express/compare/v4.18.0...v5.1.0",
        host: "github",
        built_from: "tags",
      },
    },
  ),
  availableUpdate(
    "monolog/monolog",
    "2.10.0",
    [
      updateProject("proj-3", "shop", [
        updateWorkspace(".", "lockfile", "composer update monolog/monolog", {
          resolved_version: "2.9.1",
          constraint: "~2.9",
        }),
      ]),
    ],
    {
      ecosystem: "packagist",
      resolved_versions: ["2.9.1"],
      jump: "minor",
      eligible_on: "2026-11-20T09:00:00.000Z",
      impact: "review",
      impact_reasons: ["minor_jump", "new_dependencies"],
      new_dependencies: ["psr/log"],
    },
  ),
];

/** Rows of the too new list: every newer version is still younger than the minimum release age. */
const sampleTooNewUpdates = [
  availableUpdate(
    "typescript",
    "5.4.5",
    [
      updateProject("proj-1", "api-gateway", [
        updateWorkspace(".", "lockfile", "npm update typescript", {
          resolved_version: "5.4.0",
          constraint: "~5.4.0",
          dev: true,
        }),
      ]),
    ],
    {
      resolved_versions: ["5.4.0"],
      eligible_on: "2099-12-02T09:00:00.000Z",
      too_new_note: {
        version: "5.4.6",
        eligible_on: "2099-12-04T09:00:00.000Z",
      },
    },
  ),
  availableUpdate(
    "symfony/console",
    "6.4.2",
    [
      updateProject("proj-3", "shop", [
        updateWorkspace(".", "lockfile", "composer update symfony/console", {
          resolved_version: "6.4.0",
          constraint: "^6.4",
        }),
      ]),
    ],
    {
      ecosystem: "packagist",
      resolved_versions: ["6.4.0"],
      eligible_on: "2099-12-09T09:00:00.000Z",
    },
  ),
];

// The too-new summary the list endpoint sends with every list: how many too new rows, and the earliest date.
function tooNewSummary(rows: unknown[]): {
  too_new_count: number;
  too_new_eligible_on: string | null;
} {
  const dates = (rows as { eligible_on: string }[])
    .map((row) => row.eligible_on)
    .sort();
  return { too_new_count: dates.length, too_new_eligible_on: dates[0] ?? null };
}

const sampleHeld = [
  heldUpdate(sampleUpdates[1]!, updateHold()),
  heldUpdate(
    availableUpdate("axios", "1.7.0", [
      updateProject("proj-2", "web-frontend", [
        updateWorkspace(".", "lockfile", "npm update axios"),
      ]),
    ]),
    updateHold({
      id: "hold-2",
      project_id: null,
      project_name: null,
      package: "axios",
      held_version: "1.7.0",
      bound_kind: "date",
      bound_date: "2027-01-15T00:00:00.000Z",
      reason: "Waiting for the proxy fix",
      external_url: null,
    }),
  ),
];

/** A group row: "Linting" updating eslint and its React plugin in web-frontend. */
export const sampleGroupUpdates = [
  groupUpdate(
    "group-1",
    "Linting",
    [
      {
        package: "eslint",
        resolved: "8.50.0",
        target: "8.57.0",
        source_changes: {
          url: "https://github.com/eslint/eslint/compare/v8.50.0...v8.57.0",
          host: "github",
          built_from: "tags",
        },
      },
      {
        package: "eslint-plugin-react",
        resolved: "7.30.0",
        target: "7.33.0",
        source_changes: {
          url: "https://github.com/jsx-eslint/eslint-plugin-react/compare/v7.30.0...v7.33.0",
          host: "github",
          built_from: "tags",
        },
      },
    ],
    [
      updateProject("proj-2", "web-frontend", [
        updateWorkspace(".", "lockfile", "npm update eslint", {
          package: "eslint",
          resolved_version: "8.50.0",
          constraint: "^8.50.0",
          dev: true,
        }),
        updateWorkspace(".", "lockfile", "npm update eslint-plugin-react", {
          package: "eslint-plugin-react",
          resolved_version: "7.30.0",
          constraint: "^7.30.0",
          dev: true,
        }),
      ]),
    ],
  ),
];

/** The group row held in every project until a newer version of a member is published. */
export const sampleGroupHeld = [
  heldUpdate(
    sampleGroupUpdates[0]!,
    updateHold({
      id: "hold-group",
      project_id: null,
      project_name: null,
      package: null,
      ecosystem: null,
      update_group_id: "group-1",
      update_group_name: "Linting",
      held_version: null,
      held_versions: [
        { package: "eslint", ecosystem: "npm", version: "8.57.0" },
        { package: "eslint-plugin-react", ecosystem: "npm", version: "7.33.0" },
      ],
      reason: "The new rules flag our generated code",
      external_url: null,
    }),
  ),
];

/** The Updates page with the list endpoint answered from fixtures. */
export class UpdatesPage {
  readonly page: Page;
  readonly shell: ShellPage;
  readonly heading: Locator;
  readonly list: Locator;
  readonly tooNewList: Locator;
  /** The line under the list that expands into the too new updates */
  readonly tooNewLine: Locator;
  readonly projectFilter: Locator;
  /** The "Held (N)" link to the held view */
  readonly heldLink: Locator;
  /** Query strings of the list requests the page sent, held list aside */
  readonly requests: string[] = [];
  /** Query strings of the held list requests the page sent */
  readonly heldRequests: string[] = [];
  /** Bodies of the holds the page placed */
  readonly placed: Record<string, unknown>[] = [];
  /** Ids of the holds the page lifted */
  readonly lifted: string[] = [];

  constructor(page: Page) {
    this.page = page;
    this.shell = new ShellPage(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.list = page.getByRole("region", { name: "Available updates" });
    this.tooNewList = page.getByRole("list", {
      name: "Updates too new to take",
    });
    this.tooNewLine = page.getByRole("button", {
      name: /more updates? becomes? eligible by/,
    });
    this.projectFilter = page.getByRole("combobox", { name: "Project" });
    this.heldLink = page.getByRole("link", { name: /^Held/ });
  }

  async signIn(
    options: {
      rows?: unknown[];
      tooNew?: unknown[];
      held?: unknown[];
      fail?: boolean;
      versionsAsOf?: string | null;
      /** Eligible rows by project id, as the API rates them for that project alone */
      projectRows?: Record<string, unknown[]>;
      /** The organization's projects */
      projects?: Record<string, unknown>[];
    } = {},
  ): Promise<void> {
    await this.shell.signIn();
    const projects = options.projects ?? updateProjects;
    await this.page.route(`**/api/org/${ORG}/projects**`, (route) => {
      const path = new URL(route.request().url()).pathname;
      const id = /\/projects\/([^/]+)$/.exec(path)?.[1];
      if (!id) return route.fulfill({ json: projectList(projects) });
      const project = projects.find((p) => p.id === id);
      return project
        ? route.fulfill({
            json: { status_code: 200, status: "success", data: project },
          })
        : route.fulfill({ status: 404, json: { status: "failure" } });
    });
    const held = [...(options.held ?? sampleHeld)] as Record<string, unknown>[];
    // A placed hold moves its update into the held list.
    const listed = [
      ...(options.rows ?? sampleUpdates),
      ...(options.tooNew ?? sampleTooNewUpdates),
    ] as Record<string, unknown>[];
    await this.page.route(
      (url) => url.pathname.startsWith(`/api/org/${ORG}/updates/holds`),
      (route) => {
        const request = route.request();
        if (request.method() === "POST") {
          const body = request.postDataJSON() as Record<string, unknown>;
          this.placed.push(body);
          const row = listed.find(
            (r) =>
              (r["members"] as { package: string }[])[0]!.package ===
              body["package"],
          );
          if (row) {
            held.push(heldUpdate(row, updateHold({ id: "hold-new", ...body })));
          }
          return route.fulfill({ status: 201, json: { id: "hold-new" } });
        }
        const id = new URL(request.url()).pathname.split("/").pop()!;
        this.lifted.push(id);
        held.splice(
          held.findIndex((row) => (row["hold"] as { id: string }).id === id),
          1,
        );
        return route.fulfill({ json: {} });
      },
    );
    await this.page.route(
      (url) => url.pathname === `/api/org/${ORG}/updates`,
      (route) => {
        const url = new URL(route.request().url());
        const requests =
          url.searchParams.get("tab") === "held"
            ? this.heldRequests
            : this.requests;
        requests.push(url.search);
        if (options.fail) {
          return route.fulfill({ status: 500, json: { status: "failure" } });
        }
        const tooNew = options.tooNew ?? sampleTooNewUpdates;
        const byTab: Record<string, unknown[]> = { held, too_new: tooNew };
        const tab = url.searchParams.get("tab") ?? "";
        const all = byTab[tab] ?? options.rows ?? sampleUpdates;
        const projectId = url.searchParams.get("project_id");
        const projectRows =
          tab === "eligible" && projectId
            ? options.projectRows?.[projectId]
            : undefined;
        const rows = projectId
          ? (projectRows ?? rowsOfProject(all, projectId))
          : all;
        return route.fulfill({
          json: {
            status_code: 200,
            status: "success",
            data: {
              rows,
              versions_as_of:
                options.versionsAsOf === undefined
                  ? "2026-11-30T06:00:00.000Z"
                  : options.versionsAsOf,
              ...tooNewSummary(
                projectId ? rowsOfProject(tooNew, projectId) : tooNew,
              ),
            },
          },
        });
      },
    );
  }

  async goto(path = "/updates"): Promise<void> {
    await this.shell.goto(path);
  }

  rows(list: Locator = this.list): Locator {
    return list.getByRole("listitem").filter({
      has: this.page.getByRole("heading", { level: 3 }),
    });
  }

  /** The impact section headings of the eligible list, with their counts. */
  sectionHeadings(): Locator {
    return this.list.getByRole("heading", { level: 2 });
  }

  /** One impact section's rows, by its list name ("High impact updates", "Updates to review", "Low impact updates"). */
  sectionRows(name: string): Locator {
    return this.rows(this.page.getByRole("list", { name, exact: true }));
  }

  heldRows(): Locator {
    return this.page
      .getByRole("list", { name: "Held updates" })
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("heading", { level: 3 }) });
  }

  row(pkg: string, list: Locator = this.list): Locator {
    return this.rows(list).filter({
      has: this.page.getByRole("heading", { level: 3, name: pkg, exact: true }),
    });
  }

  /** The button naming a row, which opens its side sheet or expands it on a phone */
  rowButton(pkg: string, list: Locator = this.list): Locator {
    return this.row(pkg, list).getByRole("button", { name: pkg, exact: true });
  }

  /** The side sheet of the row named `name` */
  sheet(name: string): Locator {
    return this.page.getByRole("dialog", { name, exact: true });
  }

  /** The open sheet's button to the next update */
  get nextButton(): Locator {
    return this.page
      .getByRole("dialog")
      .getByRole("button", { name: "Next update" });
  }

  /** The open sheet's button to the previous update */
  get previousButton(): Locator {
    return this.page
      .getByRole("dialog")
      .getByRole("button", { name: "Previous update" });
  }

  /** The URL's query value, null when absent */
  query(name: string): string | null {
    return new URL(this.page.url()).searchParams.get(name);
  }
}
