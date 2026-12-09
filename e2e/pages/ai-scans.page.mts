import { type Locator, type Page } from "@playwright/test";

import { aiScanEndpoint, routeEndpoints } from "./ai-scan-endpoints.page.mjs";
import { ProjectPage } from "./project.page.mjs";
import { signInAs } from "./shell.page.mjs";

const ORG = "org-123";
const PROJECT = "proj-2";
const SCAN = "scan-1";
const BASE = `/api/org/${ORG}/projects/${PROJECT}/ai_scans`;

/** An AI scan as the list and read endpoints return it. */
export function aiScan(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: SCAN,
    mode: "companion",
    status: "finished",
    stage: null,
    source_commit: "4f2c1a9e7b3d5c8a0e1f2b3c4d5e6f7a8b9c0d1e",
    progress: null,
    failure_reason: null,
    created_on: "2026-12-01T09:00:00.000Z",
    started_on: "2026-12-01T09:01:00.000Z",
    ended_on: "2026-12-01T13:30:00.000Z",
    analysis_id: "analysis-7",
    finding_count: 2,
    new_finding_count: 1,
    waiting_since: null,
    started_by_me: true,
    ...overrides,
  };
}

/** The scan page's read: the list fields plus commits and links. */
export function aiScanDetail(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    ...aiScan(),
    latest_analysis_commit: "9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b",
    link_base:
      "https://github.com/example/web-frontend/blob/4f2c1a9e7b3d5c8a0e1f2b3c4d5e6f7a8b9c0d1e/",
    ...overrides,
  };
}

/** One finding row as the findings list returns it. */
export function findingRow(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "finding-3",
    key: "F3",
    also: ["F7", "F9"],
    summary: "Order search builds SQL from the query string",
    severity: "high",
    confidence: "high",
    cwe: "CWE-89",
    weakness: "SQL Injection",
    owasp: "A03: Injection",
    file: "src/routes/orders.ts",
    line: 42,
    verdict: "accepted",
    unverified: false,
    verifier_summary:
      "Confirmed: the query string reaches the SQL text without escaping.",
    citation_flags: [],
    overlap: [{ key: "F11", by: "model" }],
    review_state: "unreviewed",
    review_expires_on: null,
    carried_from_scan_on: null,
    found_again: false,
    is_new: true,
    ...overrides,
  };
}

const sampleFindings = [
  findingRow(),
  findingRow({
    id: "finding-5",
    key: "F5",
    also: [],
    summary: "Download path joins a user file name without a check",
    severity: "medium",
    confidence: "medium",
    cwe: "CWE-22",
    weakness: "Path Traversal",
    owasp: "A01: Broken Access Control",
    file: "src/routes/files.ts",
    line: 18,
    overlap: [],
    review_state: "confirmed",
    carried_from_scan_on: "2026-11-20T09:00:00.000Z",
    is_new: false,
    citation_flags: ["Citation 2: quoted lines not found"],
  }),
];

/** The finding page's read of F3. */
export function findingDetail(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    ...findingRow(),
    explanation:
      "The q parameter reaches a raw query, so a crafted value changes the SQL.",
    source_to_sink: [
      { file: "src/routes/orders.ts", line: 30, note: "req.query.q is read" },
      { file: "src/db/orders.ts", line: 12, note: "joined into the SQL text" },
    ],
    citations: [
      {
        file: "src/db/orders.ts",
        start_line: 11,
        end_line: 12,
        lines: [
          "export function search(q: string) {",
          "  return db.query(`SELECT * FROM orders WHERE name = '${q}'`);",
        ],
        flag: null,
      },
      {
        file: "src/routes/orders.ts",
        start_line: 30,
        end_line: 30,
        lines: ["const q = String(req.query.q);"],
        flag: null,
      },
    ],
    verifier: {
      summary: "The query string reaches the SQL text without escaping.",
      reason:
        "Tracing search() shows q is interpolated into the template literal and passed to db.query.",
    },
    advice: {
      attacker: "Anyone who can open the order search, without an account.",
      impact: "They can read every order of every customer.",
      fix: "Pass q to db.query() as a parameter in src/db/orders.ts.",
      test: "Search for a single quote and expect an empty result, not an error.",
    },
    how_found: {
      slice: { key: "S2", title: "Orders API" },
      hypothesis: {
        key: "H4",
        summary: "Search input reaches SQL",
        focus: "injection",
      },
      pass: 1,
      verifier: "V3",
    },
    ticket: null,
    reviews: [],
    ...overrides,
  };
}

/** A checkpoint as the list endpoint returns it: answered by Mo Derator unless overridden. */
export function checkpoint(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "cp-2",
    seq: 2,
    kind: "triage",
    status: "answered",
    view: {
      seq: 2,
      kind: "triage",
      items: [
        {
          id: "H1",
          type: "hypothesis",
          summary: "Admin route skips the role check",
          suggestion: { action: "accept", rule: "picked" },
        },
        { id: "H2", type: "hypothesis", summary: "Login has no rate limit" },
      ],
      slices: [{ id: "S1", title: "HTTP server" }],
      catalog: ["injection", "xss"],
      progress: { hypothesesLeft: 2, pass: 0, passMax: 12 },
    },
    decision: {
      kind: "triage",
      accept: ["H1"],
      reject: ["H2"],
      marks: { H1: "suggested", H2: "typed" },
    },
    answered_by: { id: "user-1", name: "Mo Derator" },
    answered_on: "2026-12-01T09:30:00.000Z",
    created_on: "2026-12-01T09:20:00.000Z",
    ...overrides,
  };
}

function ok(data: unknown): Record<string, unknown> {
  return { status_code: 200, status: "success", data };
}

/** A hypothesis as the list endpoint returns it: waiting for its turn unless overridden. */
export function hypothesis(
  key: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    key,
    summary: `Summary of ${key}`,
    focus: "authentication",
    severity: "high",
    confidence: "medium",
    status: "picked",
    reason: `Reasoning of ${key}`,
    queue: null,
    passes: 0,
    stop: null,
    skipped_on: null,
    skipped_by: null,
    slice: { key: "S1", title: "HTTP server" },
    ...overrides,
  };
}

/** The project page and AI scan pages, with the AI scan endpoints answered from fixtures. */
export class AiScansPage extends ProjectPage {
  readonly section: Locator;
  readonly reviews: Record<string, unknown>[] = [];
  /** Descriptions of the tickets made from findings. */
  readonly tickets: string[] = [];
  readonly created: Record<string, unknown>[] = [];
  /** Scans a stop or cancel was posted for. */
  readonly stops: string[] = [];
  /** Skips and undos sent, in order. */
  readonly skips: { key: string; skipped: boolean }[] = [];
  /** Checkpoint answers posted, with the checkpoint id they were posted to. */
  readonly answers: (Record<string, unknown> & { checkpoint: string })[] = [];
  /** How often the list, the scan, its checkpoints and hypotheses were read. */
  readonly reads = { list: 0, scan: 0, checkpoints: 0, hypotheses: 0 };

  constructor(page: Page) {
    super(page);
    this.section = page.getByRole("region", { name: "AI scans" });
  }

  /** Signs in and answers the AI scan endpoints; `scans` null answers the list with 403. */
  async signInWithScans(
    options: {
      /** A list of reads answers each poll with the next one, then keeps the last */
      scans?: Record<string, unknown>[] | null;
      scanList?: Record<string, unknown>[][];
      scan?: Record<string, unknown>;
      /** The scan page's reads in turn, the last one kept */
      scanReads?: Record<string, unknown>[];
      checkpoints?: Record<string, unknown>[];
      /** The checkpoint list's reads in turn, the last one kept */
      checkpointReads?: Record<string, unknown>[][];
      /** The hypothesis list's reads in turn, the last one kept */
      hypothesisReads?: Record<string, unknown>[][];
      /** Answers a skip with this API error instead of 200 */
      skipError?: Record<string, unknown>;
      /** Answers a checkpoint answer with this API error instead of 201 */
      answerError?: Record<string, unknown>;
      findings?: Record<string, unknown>[];
      finding?: Record<string, unknown>;
      reviewError?: Record<string, unknown>;
      /** Answers the record download with this API error instead of the archive */
      recordError?: Record<string, unknown>;
      role?: number;
      /** The organization's AI scans switch; on unless given */
      aiScansEnabled?: boolean;
      /** The organization's model endpoints; one healthy endpoint unless given */
      endpoints?: Record<string, unknown>[];
      /** The refusal a start gets */
      startError?: Record<string, unknown>;
      /** The latest finished scan of the commit a new scan would read; none unless given */
      earlierRun?: Record<string, unknown> | null;
      /** The organization's projects, as the project page reads them */
      projects?: Record<string, unknown>[];
    } = {},
  ): Promise<void> {
    await this.signIn(options.projects ? { projects: options.projects } : {});
    await signInAs(this.page, options.role ?? 0, {
      ai_scans_enabled: options.aiScansEnabled ?? true,
    });
    const scans = options.scans === undefined ? [aiScan()] : options.scans;
    const findings = options.findings ?? sampleFindings;
    const finding = options.finding ?? findingDetail();
    await routeEndpoints(this.page, {
      endpoints: options.endpoints ?? [aiScanEndpoint()],
    });
    await this.page.route(
      (url) => url.pathname.startsWith(BASE),
      async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const rest = url.pathname.slice(BASE.length);
        if (rest === "" && request.method() === "POST") {
          this.created.push(request.postDataJSON() as Record<string, unknown>);
          if (options.startError) {
            return route.fulfill({
              status: Number(options.startError["status_code"] ?? 409),
              json: options.startError,
            });
          }
          return route.fulfill({ status: 201, json: { id: "scan-new" } });
        }
        if (rest === "") {
          this.reads.list++;
          if (options.scanList) {
            const list = options.scanList;
            return route.fulfill({
              json: ok(list[Math.min(this.reads.list, list.length) - 1]),
            });
          }
          return scans === null
            ? route.fulfill({
                status: 403,
                json: {
                  status_code: 403,
                  status: "failure",
                  error_code: "NotAuthorized",
                  error_message:
                    "You are not authorized to perform this action.",
                },
              })
            : route.fulfill({ json: ok(scans) });
        }
        if (rest === "/earlier_run") {
          return route.fulfill({ json: ok(options.earlierRun ?? null) });
        }
        const stop = /^\/([^/]+)\/stop$/.exec(rest);
        if (stop && request.method() === "POST") {
          this.stops.push(stop[1]!);
          return route.fulfill({ status: 201, json: {} });
        }
        if (rest === `/${SCAN}`) {
          this.reads.scan++;
          const turns = options.scanReads;
          const scan = turns
            ? turns[Math.min(this.reads.scan, turns.length) - 1]
            : options.scan;
          return route.fulfill({ json: ok(scan ?? aiScanDetail()) });
        }
        if (rest === `/${SCAN}/checkpoints`) {
          this.reads.checkpoints++;
          const turns = options.checkpointReads;
          const list = turns
            ? turns[Math.min(this.reads.checkpoints, turns.length) - 1]
            : options.checkpoints;
          return route.fulfill({ json: ok(list ?? []) });
        }
        if (rest === `/${SCAN}/hypotheses`) {
          this.reads.hypotheses++;
          const turns = options.hypothesisReads ?? [[]];
          const rows =
            turns[Math.min(this.reads.hypotheses, turns.length) - 1]!;
          return route.fulfill({
            json: ok(rows.map((h) => this.withSkip(h))),
          });
        }
        const skip = /^\/scan-1\/hypotheses\/([^/]+)\/skip$/.exec(rest);
        if (skip && request.method() === "PUT") {
          if (options.skipError) {
            return route.fulfill({
              status: Number(options.skipError["status_code"] ?? 409),
              json: options.skipError,
            });
          }
          const { skipped } = request.postDataJSON() as { skipped: boolean };
          this.skips.push({ key: skip[1]!, skipped });
          return route.fulfill({ status: 200, json: {} });
        }
        const answer = /^\/scan-1\/checkpoints\/([^/]+)\/answer$/.exec(rest);
        if (answer && request.method() === "POST") {
          this.answers.push({
            checkpoint: answer[1]!,
            ...(request.postDataJSON() as Record<string, unknown>),
          });
          if (options.answerError) {
            return route.fulfill({
              status: Number(options.answerError["status_code"] ?? 409),
              json: options.answerError,
            });
          }
          return route.fulfill({ status: 201, json: {} });
        }
        if (rest === `/${SCAN}/findings`) {
          return route.fulfill({ json: ok({ findings }) });
        }
        if (rest === `/${SCAN}/sarif`) {
          return route.fulfill({
            json: { version: "2.1.0", runs: [] },
            headers: {
              "content-disposition": 'attachment; filename="ai-scan.sarif"',
            },
          });
        }
        if (rest === `/${SCAN}/record`) {
          if (options.recordError) {
            return route.fulfill({
              status: Number(options.recordError["status_code"] ?? 503),
              json: options.recordError,
            });
          }
          return route.fulfill({
            body: "zstd archive",
            headers: {
              "content-type": "application/zstd",
              "content-disposition":
                'attachment; filename="ai-scan-scan-1-record.tar.zst"',
            },
          });
        }
        if (rest.endsWith("/reviews") && request.method() === "POST") {
          if (options.reviewError) {
            return route.fulfill({
              status: Number(options.reviewError["status_code"] ?? 400),
              json: options.reviewError,
            });
          }
          this.reviews.push(request.postDataJSON() as Record<string, unknown>);
          return route.fulfill({ status: 201, json: { id: "review-new" } });
        }
        if (rest.endsWith("/ticket") && request.method() === "POST") {
          const { description } = request.postDataJSON() as {
            description: string;
          };
          this.tickets.push(description);
          return route.fulfill({
            status: 201,
            json: ok({ created: true, ticket_id: "ticket-9" }),
          });
        }
        if (/^\/scan-1\/findings\/[^/]+$/.test(rest)) {
          // Once a ticket is made, the finding has it.
          const made = this.tickets.length > 0 && !finding["ticket"];
          return route.fulfill({
            json: ok(
              made
                ? {
                    ...finding,
                    ticket: {
                      id: "ticket-9",
                      title: finding["summary"],
                      status: "OPEN",
                    },
                  }
                : finding,
            ),
          });
        }
        return route.fulfill({ status: 404, json: { status: "failure" } });
      },
    );
  }

  // A hypothesis with the last skip or undo sent for it applied.
  private withSkip(h: Record<string, unknown>): Record<string, unknown> {
    const last = this.skips.filter((s) => s.key === h["key"]).at(-1);
    if (!last) return h;
    return {
      ...h,
      skipped_on: last.skipped ? "2026-12-01T10:13:00.000Z" : null,
      skipped_by: last.skipped ? { id: "user-1", name: "Mo Derator" } : null,
    };
  }

  async gotoScan(query = ""): Promise<void> {
    await this.updates.shell.goto(
      `/project/${PROJECT}/ai-scans/${SCAN}${query}`,
    );
  }

  async gotoFinding(key = "F3"): Promise<void> {
    await this.updates.shell.goto(
      `/project/${PROJECT}/ai-scans/${SCAN}/findings/${key}`,
    );
  }

  /** The Findings tab's content. */
  get findings(): Locator {
    return this.page.getByRole("tabpanel", { name: "Findings" });
  }

  /** The three review choices of a listed finding. */
  findingReview(key: string): Locator {
    return this.findings.getByRole("group", { name: `Review of ${key}` });
  }

  /** The Live tab's table of a waiting checkpoint. */
  get answerTable(): Locator {
    return this.page
      .getByRole("region", { name: "Waiting for an answer" })
      .getByRole("table");
  }

  /** The Live tab's checkpoint timeline. */
  get timeline(): Locator {
    return this.page.getByRole("list", { name: "Checkpoint timeline" });
  }

  findingRow(key: string): Locator {
    return this.findings
      .getByRole("listitem")
      .filter({ has: this.page.getByText(key, { exact: true }) });
  }
}
