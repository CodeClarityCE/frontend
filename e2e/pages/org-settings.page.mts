import { type Locator, type Page, type Route } from "@playwright/test";

import { orgListRow } from "../fixtures/memberships.mjs";

import { ShellPage } from "./shell.page.mjs";

export const ORG = "org-123";

/** An organisation as the API returns it, with readable defaults. */
export function organization(
  id: string,
  name: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    name,
    color_scheme: "1",
    description: `${name} description`,
    role: 0,
    personal: false,
    created_on: "2024-01-01T00:00:00Z",
    joined_on: "2024-01-15T00:00:00Z",
    number_of_members: 3,
    organizationMemberships: [],
    created_by: { id: "u-1", handle: "johndoe", first_name: "John" },
    ...overrides,
  };
}

/** A membership row of GET /org. */
export function membership(
  org: Record<string, unknown>,
): Record<string, unknown> {
  return orgListRow(org);
}

const sampleOrg = organization(ORG, "Test Organization", {
  description: "Test org",
});

const sampleMemberships = [
  membership(sampleOrg),
  membership(
    organization("org-456", "Research Lab", {
      role: 3,
      number_of_members: 12,
      joined_on: "2025-03-02T00:00:00Z",
    }),
  ),
  membership(
    organization("org-789", "Personal space", {
      personal: true,
      number_of_members: 1,
      joined_on: "2023-06-10T00:00:00Z",
    }),
  ),
];

interface UpdateGroupBody {
  name: string;
  patterns: string[];
}

/** An update group as the API lists it. */
export function updateGroup(
  id: string,
  body: UpdateGroupBody,
): Record<string, unknown> {
  return {
    id,
    ...body,
    created_by_name: "Jane Doe",
    created_on: "2026-11-02T09:00:00.000Z",
    updated_on: "2026-11-02T09:00:00.000Z",
  };
}

export const sampleGroups = [
  updateGroup("group-1", {
    name: "Linting",
    patterns: ["eslint*", "@typescript-eslint/*"],
  }),
];

/** An update group suggestion as the API lists it. */
export function groupSuggestion(
  scope: string,
  packages: string[],
): Record<string, unknown> {
  return {
    key: `scope:${scope}`,
    source: "scope",
    name: scope,
    patterns: [`${scope}/*`],
    packages,
  };
}

export const sampleSuggestions = [
  groupSuggestion("@babel", ["@babel/cli", "@babel/core", "@babel/preset-env"]),
  groupSuggestion("@nestjs", ["@nestjs/common", "@nestjs/core"]),
];

// True when a glob-style group pattern matches the package name.
function matches(pattern: string, name: string): boolean {
  const source = [...pattern]
    .map((c) => {
      if (c === "*") return ".*";
      if (c === "?") return ".";
      return c.replace(/[.+^$|\\/()[\]{}-]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${source}$`, "i").test(name);
}

function paginated(data: unknown[]): Record<string, unknown> {
  return {
    data,
    page: 0,
    entry_count: data.length,
    entries_per_page: 100,
    total_entries: data.length,
    total_pages: 1,
    matching_count: data.length,
    filter_count: {},
    status_code: 200,
    status: "success",
  };
}

/** The organisations list, creation and overview pages, with their API mocked. */
export class OrgSettingsPage {
  readonly page: Page;
  readonly shell: ShellPage;
  readonly heading: Locator;
  readonly table: Locator;
  readonly filter: Locator;
  readonly orgNav: Locator;
  /** Requests the page sent that change data, as "METHOD path". */
  readonly writes: string[] = [];
  /** Bodies of the organisations created. */
  readonly created: unknown[] = [];
  /** Update group writes, as "METHOD path" with the body sent. */
  readonly groupWrites: { request: string; body: unknown }[] = [];

  constructor(page: Page) {
    this.page = page;
    this.shell = new ShellPage(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.table = page.getByRole("table", { name: "Organisations" });
    this.filter = page.getByRole("searchbox", {
      name: "Filter organisations",
    });
    this.orgNav = this.shell.nav.locator("[data-sidebar=menu-badge]");
  }

  /** Signs in and answers the organisation endpoints. */
  async signIn(
    options: {
      memberships?: unknown[];
      org?: Record<string, unknown>;
      failList?: boolean;
      failWrite?: { status: number; error_code: string };
      /** The organisation's update groups */
      groups?: Record<string, unknown>[];
      /** The refusal a group save gets, such as an overlap */
      refuseGroup?: Record<string, unknown>;
      /** The update group suggestions; those whose packages a group claims are left out */
      suggestions?: Record<string, unknown>[];
    } = {},
  ): Promise<void> {
    await this.shell.signIn();
    const org = options.org ?? sampleOrg;

    const groups = [...(options.groups ?? sampleGroups)];
    await this.page.route(
      (url) => url.pathname.startsWith(`/api/org/${ORG}/updates/groups`),
      (route: Route) => {
        const request = route.request();
        const method = request.method();
        if (method === "GET") {
          return route.fulfill({
            json: { status_code: 200, status: "success", data: groups },
          });
        }
        const path = new URL(request.url()).pathname.replace(/^\/api/, "");
        const body: unknown =
          method === "DELETE" ? null : request.postDataJSON();
        this.groupWrites.push({ request: `${method} ${path}`, body });
        if (options.refuseGroup && method !== "DELETE") {
          return route.fulfill({
            status: 409,
            json: {
              status_code: 409,
              status: "failure",
              ...options.refuseGroup,
            },
          });
        }
        const id = path.split("/").pop()!;
        const at = groups.findIndex((g) => g["id"] === id);
        if (method === "DELETE") groups.splice(at, 1);
        if (method === "PATCH")
          groups[at] = { ...groups[at], ...(body as object) };
        if (method === "POST") {
          groups.push(updateGroup("group-new", body as UpdateGroupBody));
          return route.fulfill({ status: 201, json: { id: "group-new" } });
        }
        return route.fulfill({ json: {} });
      },
    );

    // Registered after the groups route, so it answers the suggestions paths first.
    const suggestions = [...(options.suggestions ?? [])];
    await this.page.route(
      (url) =>
        url.pathname.startsWith(`/api/org/${ORG}/updates/groups/suggestions`),
      (route: Route) => {
        const request = route.request();
        if (request.method() === "GET") {
          const claimed = (name: string): boolean =>
            groups.some((g) =>
              (g["patterns"] as string[]).some((p) => matches(p, name)),
            );
          const data = suggestions.filter(
            (s) => !(s["packages"] as string[]).some(claimed),
          );
          return route.fulfill({
            json: { status_code: 200, status: "success", data },
          });
        }
        const path = new URL(request.url()).pathname.replace(/^\/api/, "");
        const body = request.postDataJSON() as { key: string };
        this.groupWrites.push({ request: `POST ${path}`, body });
        const at = suggestions.findIndex((s) => s["key"] === body.key);
        if (at >= 0) suggestions.splice(at, 1);
        return route.fulfill({ status: 201, json: {} });
      },
    );

    await this.page.route(
      (url) => /^\/api\/org(\/[^/]+(\/leave_org)?)?$/.test(url.pathname),
      async (route: Route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(/^\/api/, "");
        const method = request.method();
        if (method !== "GET") {
          this.writes.push(`${method} ${path}`);
          if (method === "POST" && path === "/org") {
            this.created.push(request.postDataJSON());
          }
          if (options.failWrite) {
            return route.fulfill({
              status: options.failWrite.status,
              json: {
                status_code: options.failWrite.status,
                status: "failure",
                error_code: options.failWrite.error_code,
                error_message: options.failWrite.error_code,
              },
            });
          }
          return route.fulfill({
            json: { id: "org-new", status_code: 200, status: "success" },
          });
        }
        if (path === "/org") {
          if (options.failList) {
            return route.fulfill({ status: 500, json: {} });
          }
          return route.fulfill({
            json: paginated(options.memberships ?? sampleMemberships),
          });
        }
        if (path === `/org/${ORG}`)
          return route.fulfill({ json: { data: org } });
        return route.fallback();
      },
    );
  }

  async gotoList(): Promise<void> {
    await this.shell.goto("/orgs/list");
  }

  async gotoCreate(): Promise<void> {
    await this.shell.goto("/orgs/add");
  }

  async gotoOverview(): Promise<void> {
    await this.shell.goto(`/orgs/manage/main/${ORG}`);
  }

  rows(): Locator {
    return this.table
      .getByRole("row")
      .filter({ has: this.page.getByRole("cell") });
  }

  /** A link among the organisation settings pages in the sidebar. */
  subLink(name: string): Locator {
    return this.orgNav.getByRole("link", { name, exact: true });
  }
}
