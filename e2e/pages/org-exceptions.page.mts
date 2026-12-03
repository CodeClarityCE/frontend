import { type Locator, type Page, type Route } from "@playwright/test";

import { org, ShellPage } from "./shell.page.mjs";

const ORG = org.id;

/** Pages see this as now, so expiry dates stay stable. */
const NOW = new Date("2026-11-13T12:00:00Z");

/** An exception as GET /org/:org/exceptions lists it. */
export interface ExceptionRow {
  id: string;
  project_id: string | null;
  project_name: string | null;
  vulnerability_id: string;
  package: string | null;
  ecosystem: string | null;
  version: string | null;
  kind: string;
  justification: string | null;
  statement: string;
  external_url: string | null;
  expires_on: string | null;
  created_by_name: string | null;
  created_on: string;
  updated_on: string;
  ended_on: string | null;
  end_reason: string | null;
  ended_by_name: string | null;
  matched_instance_count: number;
}

/** An active not-affected exception in web-frontend unless overridden. */
export function exceptionRow(
  overrides: Partial<ExceptionRow> = {},
): ExceptionRow {
  return {
    id: "exc-1",
    project_id: "proj-1",
    project_name: "web-frontend",
    vulnerability_id: "CVE-2024-4067",
    package: "micromatch",
    ecosystem: "npm",
    version: "4.0.5",
    kind: "not_affected",
    justification: "vulnerable_code_not_in_execute_path",
    statement: "We never pass user input to micromatch.",
    external_url: "https://issues.example.com/42",
    expires_on: null,
    created_by_name: "John Doe",
    created_on: "2026-10-01T09:00:00.000Z",
    updated_on: "2026-10-02T09:00:00.000Z",
    ended_on: null,
    end_reason: null,
    ended_by_name: null,
    matched_instance_count: 2,
    ...overrides,
  };
}

/** The list endpoint's answer for one page of these exceptions. */
export function exceptionList(
  rows: ExceptionRow[],
  total = rows.length,
  page = 0,
  entriesPerPage = 20,
): Record<string, unknown> {
  return {
    status_code: 200,
    status: "success",
    data: rows,
    page,
    entry_count: rows.length,
    entries_per_page: entriesPerPage,
    total_entries: total,
    total_pages: Math.ceil(total / entriesPerPage),
    matching_count: total,
    filter_count: {},
  };
}

const DAY = 86_400_000;

// Whether a listed exception has ended at NOW, as the API decides.
const ended = (row: ExceptionRow): boolean =>
  row.ended_on !== null ||
  (row.expires_on !== null && Date.parse(row.expires_on) <= NOW.getTime());

// Keeps the rows the query's filters keep, as the API does.
function filtered(
  rows: ExceptionRow[],
  query: URLSearchParams,
): ExceptionRow[] {
  const state = query.get("state") ?? "active";
  const kinds = query.get("kind")?.split(",");
  const projects = query.get("project")?.split(",");
  const within = query.get("expiring_within_days");
  const vulnerability = query.get("vulnerability_id")?.toUpperCase();
  const pkg = query.get("package")?.toUpperCase();
  return rows.filter(
    (row) =>
      (state === "all" || (state === "ended") === ended(row)) &&
      (!kinds || kinds.includes(row.kind)) &&
      (!projects ||
        row.project_id === null ||
        projects.includes(row.project_id)) &&
      (!within ||
        (row.expires_on !== null &&
          Date.parse(row.expires_on) > NOW.getTime() &&
          Date.parse(row.expires_on) <=
            NOW.getTime() + Number(within) * DAY)) &&
      (!vulnerability ||
        row.vulnerability_id.toUpperCase().includes(vulnerability)) &&
      (!pkg || (row.package ?? "").toUpperCase().includes(pkg)),
  );
}

interface SignInOptions {
  /** What the page sees as now; NOW when absent */
  now?: Date;
  /** The organization's exceptions when the page opens. */
  exceptions?: ExceptionRow[];
  /** The signed-in member's role: 0 owner, 1 admin, 3 user. */
  role?: number;
  /** Answer edits with a 500. */
  failEdit?: boolean;
}

/** The organisation Exceptions page, with its API mocked. */
export class OrgExceptionsPage {
  readonly page: Page;
  readonly shell: ShellPage;
  readonly heading: Locator;
  /** The organization's exceptions as the mocked API holds them. */
  exceptions: ExceptionRow[] = [];
  /** Query strings of list requests, in order. */
  readonly queries: URLSearchParams[] = [];
  /** Ids and bodies of edits, in order. */
  readonly edits: { id: string; body: Record<string, unknown> }[] = [];
  /** Ids of revoked exceptions, in order. */
  readonly revoked: string[] = [];

  constructor(page: Page) {
    this.page = page;
    this.shell = new ShellPage(page);
    this.heading = page.getByRole("heading", { level: 1 }).last();
  }

  /** Signs in and answers the exception endpoints from `this.exceptions`. */
  async signIn(options: SignInOptions = {}): Promise<void> {
    this.exceptions = [...(options.exceptions ?? [])];
    await this.page.clock.install({ time: options.now ?? NOW });
    await this.shell.signIn();
    if (options.role !== undefined) {
      const role = options.role;
      await this.page.route(`**/api/org/${ORG}`, (route) =>
        route.fulfill({ json: { data: { ...org, role } } }),
      );
    }
    await this.page.route(`**/api/org/${ORG}/exceptions?*`, (route) => {
      const query = new URL(route.request().url()).searchParams;
      this.queries.push(query);
      const page = Number(query.get("page") ?? 0);
      const size = Number(query.get("entries_per_page") ?? 20);
      const rows = filtered(this.exceptions, query);
      return route.fulfill({
        json: exceptionList(
          rows.slice(page * size, (page + 1) * size),
          rows.length,
          page,
          size,
        ),
      });
    });
    await this.page.route(`**/api/org/${ORG}/exceptions/*`, (route: Route) => {
      const id = route.request().url().split("/").pop()!;
      const body = route.request().postDataJSON() as Record<string, unknown>;
      this.edits.push({ id, body });
      if (options.failEdit) {
        return route.fulfill({
          status: 500,
          json: { status_code: 500, status: "failure", error_code: "x" },
        });
      }
      this.exceptions = this.exceptions.map((row) =>
        row.id === id
          ? { ...row, ...body, updated_on: NOW.toISOString() }
          : row,
      );
      return route.fulfill({ json: { status_code: 200, status: "success" } });
    });
    await this.page.route(
      `**/api/org/${ORG}/exceptions/*/revoke`,
      (route: Route) => {
        const id = route.request().url().split("/").at(-2)!;
        this.revoked.push(id);
        this.exceptions = this.exceptions.map((row) =>
          row.id === id
            ? {
                ...row,
                ended_on: NOW.toISOString(),
                end_reason: "revoked",
                ended_by_name: "John Doe",
              }
            : row,
        );
        return route.fulfill({ json: { status_code: 200, status: "success" } });
      },
    );
  }

  async goto(): Promise<void> {
    await this.shell.goto(`/orgs/manage/exceptions/${ORG}`);
  }

  /** The table of exceptions. */
  get list(): Locator {
    return this.page.getByRole("table", { name: "Exceptions" });
  }

  /** The list row of the exception of this vulnerability. */
  row(vulnerabilityId: string): Locator {
    return this.list.getByRole("row").filter({ hasText: vulnerabilityId });
  }

  /** The state tab with this name: Active, Ended or All. */
  tab(name: string): Locator {
    return this.page.getByRole("tab", { name, exact: true });
  }

  get editDialog(): Locator {
    return this.page.getByRole("dialog", { name: /^Edit the exception/ });
  }

  get revokeDialog(): Locator {
    return this.page.getByRole("alertdialog");
  }

  /** The newest list request's query. */
  get lastQuery(): URLSearchParams {
    return this.queries.at(-1)!;
  }
}
