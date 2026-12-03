// Captures real API responses for the fixture contract check.
// Run against a dev stack with a seeded user, from the frontend directory:
//   node e2e/contracts/capture.mts
// Env: CONTRACT_API (default http://localhost:3000), CONTRACT_EMAIL,
// CONTRACT_PASSWORD, CONTRACT_ORG (id of a team org with a license policy).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = process.env.CONTRACT_API ?? "http://localhost:3000";
const email = process.env.CONTRACT_EMAIL ?? "john.doe@codeclarity.io";
const password = process.env.CONTRACT_PASSWORD ?? "ThisIs4Str0ngP4ssW0rd?";
const dir = dirname(fileURLToPath(import.meta.url));

// Sends a request on the sign-in's cookie, with the header the API requires on it.
async function call(path: string, cookie: string): Promise<unknown> {
  const response = await fetch(`${api}${path}`, {
    headers: { cookie, "x-codeclarity-csrf": "1" },
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

// Signs in and returns the access cookie the API set.
async function signIn(): Promise<string> {
  const response = await fetch(`${api}/auth/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(`/auth/authenticate: HTTP ${response.status}`);
  }
  const access = response.headers
    .getSetCookie()
    .find((c) => c.startsWith("__Host-Http-cc_access="));
  if (!access) throw new Error("The sign-in set no access cookie.");
  return access.split(";")[0]!;
}

interface List {
  data: {
    id: string;
    organization?: { id: string };
    analyses?: { id: string; status: string }[];
  }[];
}

const cookie = await signIn();

const orgs = (await call("/org?page=0&entries_per_page=50", cookie)) as List;
const orgIds = process.env.CONTRACT_ORG
  ? [process.env.CONTRACT_ORG]
  : orgs.data.map((m) => m.organization!.id);

// Picks the first organisation that has a license policy to read back.
let org: string | undefined;
let policy: string | undefined;
for (const id of orgIds) {
  const policies = (await call(
    `/org/${id}/policies/license_policy?page=0&entries_per_page=1`,
    cookie,
  )) as List;
  const [first] = policies.data;
  if (first) {
    org = id;
    policy = first.id;
    break;
  }
}
if (!org || !policy) {
  throw new Error("No organisation has a license policy: create one first.");
}

// Picks the first organisation that has a ticket to read back.
interface TicketList {
  data: { id: string; project_id: string }[];
}
let ticketPaths: Record<string, [string, string]> = {};
for (const id of orgIds) {
  const tickets = (await call(
    `/org/${id}/tickets?page=0&entries_per_page=1`,
    cookie,
  )) as TicketList;
  const first = tickets.data[0];
  if (first) {
    ticketPaths = {
      "ticket-detail": [
        "GET /org/:org/tickets/:ticket",
        `/org/${id}/tickets/${first.id}`,
      ],
      "project-tickets": [
        "GET /org/:org/projects/:project/tickets",
        `/org/${id}/projects/${first.project_id}/tickets?page=0&entries_per_page=100`,
      ],
    };
    break;
  }
}
if (Object.keys(ticketPaths).length === 0) {
  throw new Error("No organisation has a ticket: create one first.");
}

// Picks an analysis to read back, preferring a failed one.
let failedPath: string | undefined;
let anyPath: string | undefined;
let projectPath: string | undefined;
let projectListPath: string | undefined;
for (const id of orgIds) {
  const projects = (await call(
    `/org/${id}/projects?page=0&entries_per_page=50`,
    cookie,
  )) as List;
  for (const project of projects.data) {
    projectPath ??= `/org/${id}/projects/${project.id}`;
    projectListPath ??= `/org/${id}/projects?page=0&entries_per_page=100&search_key=&sort_key=name&sort_direction=ASC`;
    for (const analysis of project.analyses ?? []) {
      const path = `/org/${id}/projects/${project.id}/analyses/${analysis.id}`;
      anyPath ??= path;
      if (analysis.status === "failure") failedPath ??= path;
    }
  }
}
const analysisPath = failedPath ?? anyPath;
if (!analysisPath) {
  throw new Error("No project has an analysis: run one first.");
}

// Picks an organisation vulnerability whose page has a ticket, a weakness and
// a remediation, so their shapes are captured too.
interface VulnerabilityPage {
  data: {
    details: { weaknesses: unknown[] };
    projects: {
      instances: { ticket: unknown }[];
      remediations: unknown[];
    }[];
  };
}
let vulnerabilityPath: string | undefined;
for (const id of orgIds) {
  const list = (await call(
    `/org/${id}/vulnerabilities?page=0&entries_per_page=50`,
    cookie,
  )) as { data: { vulnerability_id: string }[] };
  for (const { vulnerability_id } of list.data) {
    const path = `/org/${id}/vulnerabilities/${encodeURIComponent(vulnerability_id)}`;
    const { data } = (await call(path, cookie)) as VulnerabilityPage;
    const rich =
      data.details.weaknesses.length > 0 &&
      data.projects.some(
        (p) => p.remediations.length > 0 && p.instances.some((i) => i.ticket),
      );
    if (rich) {
      vulnerabilityPath = path;
      break;
    }
  }
  if (vulnerabilityPath) break;
}
if (!vulnerabilityPath) {
  throw new Error(
    "No vulnerability has a ticket and a remediation: open a ticket first.",
  );
}

// Replaces project names, which can name private repositories, with a placeholder.
function redactProjectNames(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactProjectNames);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [
        key,
        key === "project_name" && typeof v === "string"
          ? "example/project"
          : redactProjectNames(v),
      ]),
    );
  }
  return value;
}

// Replaces a project's own names and links, which can name private repositories.
function redactProject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactProject);
  if (!value || typeof value !== "object") return value;
  const project = value as Record<string, unknown>;
  return {
    ...project,
    name: "example/project",
    description: "example/project",
    url: "",
  };
}

const captures: Record<string, [string, string]> = {
  ...ticketPaths,
  "org-vulnerability": [
    "GET /org/:org/vulnerabilities/:vulnerability",
    vulnerabilityPath,
  ],
  "org-vulnerability-freshness": [
    "GET /org/:org/vulnerabilities/:vulnerability/freshness",
    `${vulnerabilityPath}/freshness`,
  ],
  "auth-user": ["GET /auth/user", "/auth/user"],
  "organization-list": ["GET /org", "/org?page=0&entries_per_page=50"],
  members: [
    "GET /org/:org/members",
    `/org/${org}/members?page=0&entries_per_page=50`,
  ],
  "license-policy": [
    "GET /org/:org/policies/license_policy/:policy",
    `/org/${org}/policies/license_policy/${policy}`,
  ],
  "license-policy-list": [
    "GET /org/:org/policies/license_policy",
    `/org/${org}/policies/license_policy?page=0&entries_per_page=100`,
  ],
  // Needs a revoked exception; keep one row.
  "exception-list": [
    "GET /org/:org/exceptions",
    `/org/${org}/exceptions?state=ended&entries_per_page=1`,
  ],
  // Needs the account to be an admin of the organisation.
  "organization-token-list": ["GET /org/:org/tokens", `/org/${org}/tokens`],
  analysis: [
    "GET /org/:org/projects/:project/analyses/:analysis",
    analysisPath,
  ],
  // Needs a current analysis declaring a dependency with a newer eligible version.
  "available-updates": [
    "GET /org/:org/updates",
    `/org/${org}/updates?tab=eligible`,
  ],
  "available-updates-too-new": [
    "GET /org/:org/updates",
    `/org/${org}/updates?tab=too_new`,
  ],
  // Needs an active hold on one of those updates.
  "held-updates": ["GET /org/:org/updates", `/org/${org}/updates?tab=held`],
  // Needs an update group claiming packages with eligible updates; keep only its row.
  "available-updates-group": [
    "GET /org/:org/updates",
    `/org/${org}/updates?tab=eligible`,
  ],
  // Needs a hold on that group; keep only its row.
  "held-group-updates": [
    "GET /org/:org/updates",
    `/org/${org}/updates?tab=held`,
  ],
  // Needs the account to be an admin of the organisation and one update group.
  "update-groups": [
    "GET /org/:org/updates/groups",
    `/org/${org}/updates/groups`,
  ],
  // Needs projects declaring two or more packages of one npm scope that no group claims.
  "update-group-suggestions": [
    "GET /org/:org/updates/groups/suggestions",
    `/org/${org}/updates/groups/suggestions`,
  ],
};

// One project and the organization's project list, for the project page and the Updates filter.
const projectCaptures: Record<string, [string, string]> = {
  project: ["GET /org/:org/projects/:project", projectPath!],
  "project-list": ["GET /org/:org/projects", projectListPath!],
};
for (const [name, [endpoint, path]] of Object.entries(projectCaptures)) {
  const response = (await call(path, cookie)) as { data: unknown };
  const file = join(dir, `${name}.json`);
  const redacted = { ...response, data: redactProject(response.data) };
  writeFileSync(
    file,
    `${JSON.stringify({ endpoint, response: redacted }, null, 2)}\n`,
  );
  process.stdout.write(`wrote ${file}\n`);
}

for (const [name, [endpoint, path]] of Object.entries(captures)) {
  const response = redactProjectNames(await call(path, cookie));
  const file = join(dir, `${name}.json`);
  writeFileSync(file, `${JSON.stringify({ endpoint, response }, null, 2)}\n`);
  process.stdout.write(`wrote ${file}\n`);
}
