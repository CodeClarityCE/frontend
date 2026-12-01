import { type Locator, type Page } from "@playwright/test";

import { ShellPage } from "./shell.page.mjs";

const ORG = "org-123";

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
    project_count: projects.length,
    projects,
    is_new: overrides.is_new ?? false,
    done_count: overrides.done_count ?? 0,
    total_count:
      overrides.total_count ?? projects.length + (overrides.done_count ?? 0),
    hold: null,
  };
}

/** A hold as a Held tab row names it, with readable defaults. */
export function updateHold(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "hold-1",
    project_id: "proj-1",
    project_name: "api-gateway",
    package: "express",
    ecosystem: "npm",
    update_group_id: null,
    held_version: "5.1.0",
    bound_kind: "version",
    bound_date: null,
    reason: "Our middleware breaks on Express 5",
    external_url: "https://github.com/acme/api/issues/12",
    created_by_name: "Jane Doe",
    created_on: "2026-11-29T09:00:00.000Z",
    ...overrides,
  };
}

/** A row of the Held tab: an update with the hold that keeps it there. */
export function heldUpdate(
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
      resolved_vulnerability_count: 2,
      resolved_vulnerability_id: "CVE-2021-23337",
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

export const sampleHeld = [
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

/** The Updates page with the list endpoint answered from fixtures. */
export class UpdatesPage {
  readonly page: Page;
  readonly shell: ShellPage;
  readonly heading: Locator;
  readonly list: Locator;
  readonly projectFilter: Locator;
  /** Query strings of the list requests the page sent */
  readonly requests: string[] = [];
  /** Bodies of the holds the page placed */
  readonly placed: Record<string, unknown>[] = [];
  /** Ids of the holds the page lifted */
  readonly lifted: string[] = [];

  constructor(page: Page) {
    this.page = page;
    this.shell = new ShellPage(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.list = page.getByRole("list", { name: "Available updates" });
    this.projectFilter = page.getByRole("combobox", { name: "Project" });
  }

  async signIn(
    options: {
      rows?: unknown[];
      held?: unknown[];
      fail?: boolean;
      versionsAsOf?: string | null;
    } = {},
  ): Promise<void> {
    await this.shell.signIn();
    const held = [...(options.held ?? sampleHeld)] as Record<string, unknown>[];
    await this.page.route(
      (url) => url.pathname.startsWith(`/api/org/${ORG}/updates/holds`),
      (route) => {
        const request = route.request();
        if (request.method() === "POST") {
          this.placed.push(request.postDataJSON() as Record<string, unknown>);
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
        const search = new URL(route.request().url()).search;
        this.requests.push(search);
        if (options.fail) {
          return route.fulfill({ status: 500, json: { status: "failure" } });
        }
        const rows = search.includes("tab=held")
          ? held
          : (options.rows ?? sampleUpdates);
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
      },
    );
  }

  async goto(path = "/updates"): Promise<void> {
    await this.shell.goto(path);
  }

  rows(): Locator {
    return this.list.getByRole("listitem").filter({
      has: this.page.getByRole("heading", { level: 3 }),
    });
  }

  heldRows(): Locator {
    return this.page
      .getByRole("list", { name: "Held updates" })
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("heading", { level: 3 }) });
  }

  row(pkg: string): Locator {
    return this.rows().filter({
      has: this.page.getByRole("heading", { level: 3, name: pkg, exact: true }),
    });
  }
}
