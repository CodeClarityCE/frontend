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
  return {
    key: `package:${ecosystem}:${pkg}:${kind}:${target}`,
    kind: "package",
    target_kind: kind,
    members: [
      {
        package: pkg,
        ecosystem,
        resolved_versions: overrides.resolved_versions ?? ["4.17.15"],
        target_version: target,
        published_on: "2026-11-20T09:00:00.000Z",
        jump: overrides.jump ?? "patch",
        changelog_url: overrides.changelog_url ?? null,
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
    projects,
    is_new: overrides.is_new ?? false,
    done_count: overrides.done_count ?? 0,
    total_count:
      overrides.total_count ?? projects.length + (overrides.done_count ?? 0),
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

/** Rows of the Too new tab: every newer version is still younger than the minimum release age. */
export const sampleTooNewUpdates = [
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
];

/** The Updates page with the list endpoint answered from fixtures. */
export class UpdatesPage {
  readonly page: Page;
  readonly shell: ShellPage;
  readonly heading: Locator;
  readonly list: Locator;
  readonly tooNewList: Locator;
  readonly projectFilter: Locator;
  /** Query strings of the list requests the page sent */
  readonly requests: string[] = [];

  constructor(page: Page) {
    this.page = page;
    this.shell = new ShellPage(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.list = page.getByRole("list", { name: "Available updates" });
    this.tooNewList = page.getByRole("list", {
      name: "Updates too new to take",
    });
    this.projectFilter = page.getByRole("combobox", { name: "Project" });
  }

  async signIn(
    options: {
      rows?: unknown[];
      tooNew?: unknown[];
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
    await this.page.route(`**/api/org/${ORG}/updates**`, (route) => {
      this.requests.push(new URL(route.request().url()).search);
      if (options.fail) {
        return route.fulfill({ status: 500, json: { status: "failure" } });
      }
      const query = new URL(route.request().url()).searchParams;
      const tab = query.get("tab");
      const projectId = query.get("project_id");
      const all =
        tab === "too_new"
          ? (options.tooNew ?? sampleTooNewUpdates)
          : (options.rows ?? sampleUpdates);
      const rows = projectId
        ? (options.projectRows?.[projectId] ?? rowsOfProject(all, projectId))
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
          },
        },
      });
    });
  }

  async goto(path = "/updates"): Promise<void> {
    await this.shell.goto(path);
  }

  rows(list: Locator = this.list): Locator {
    return list.getByRole("listitem").filter({
      has: this.page.getByRole("heading", { level: 3 }),
    });
  }

  row(pkg: string, list: Locator = this.list): Locator {
    return this.rows(list).filter({
      has: this.page.getByRole("heading", { level: 3, name: pkg, exact: true }),
    });
  }
}
