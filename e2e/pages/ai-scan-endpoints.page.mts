import { type Page, type Route } from "@playwright/test";

const ORG = "org-123";
const BASE = `/api/org/${ORG}/ai_scan_endpoints`;

/** An AI scan endpoint as an ADMIN reads it from the list. */
export function aiScanEndpoint(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "endpoint-1",
    name: "Lab Ollama",
    kind: "ollama",
    model: "qwen4-35b-a3b-scan:128k",
    measured: true,
    status: "ok",
    status_error: null,
    checked_at: "2026-12-05T08:30:00.000Z",
    base_url: "http://ollama.lab.example:11434",
    context_length: 131072,
    max_concurrent_scans: 1,
    created_on: "2026-12-01T09:00:00.000Z",
    ...overrides,
  };
}

/** A preflight result as verify and test return it. */
export function preflightResult(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    ok: true,
    error: null,
    version: "0.13.1",
    context_length: 131072,
    ...overrides,
  };
}

export function endpointList(
  endpoints: Record<string, unknown>[],
): Record<string, unknown> {
  return { status_code: 200, status: "success", data: endpoints };
}

function refusal(status: number, code: string): Record<string, unknown> {
  return {
    status_code: status,
    status: "failure",
    error_code: code,
    error_message: code,
  };
}

interface EndpointRoutes {
  /** Writes sent, as "METHOD path" with the body */
  writes: { request: string; body: unknown }[];
}

/**
 * Answers the organization's AI scan endpoints from a mutable list. `verify` and `test`
 * answer with the given results; `refuseSave` answers create and update with that code.
 */
export async function routeEndpoints(
  page: Page,
  options: {
    endpoints?: Record<string, unknown>[];
    verify?: Record<string, unknown>;
    test?: Record<string, unknown>;
    refuseSave?: { status: number; error_code: string };
  } = {},
): Promise<EndpointRoutes> {
  const endpoints = [...(options.endpoints ?? [aiScanEndpoint()])];
  const routes: EndpointRoutes = { writes: [] };
  await page.route(
    (url) => url.pathname.startsWith(BASE),
    (route: Route) => {
      const request = route.request();
      const method = request.method();
      const path = new URL(request.url()).pathname.replace(/^\/api/, "");
      const rest = path.slice(BASE.length - "/api".length);
      if (method === "GET" && rest === "") {
        return route.fulfill({ json: endpointList(endpoints) });
      }
      const body: unknown =
        method === "DELETE" ? null : (request.postDataJSON() ?? null);
      routes.writes.push({ request: `${method} ${path}`, body });
      if (rest === "/verify") {
        return route.fulfill({
          json: { data: options.verify ?? preflightResult() },
        });
      }
      if (rest.endsWith("/test")) {
        const id = rest.split("/")[1];
        const result = options.test ?? preflightResult();
        const checked_at = "2026-12-06T10:00:00.000Z";
        const at = endpoints.findIndex((e) => e["id"] === id);
        if (at >= 0) {
          endpoints[at] = {
            ...endpoints[at],
            status: result["ok"] ? "ok" : "failing",
            status_error: result["error"],
            checked_at,
          };
        }
        return route.fulfill({ json: { data: { ...result, checked_at } } });
      }
      if (options.refuseSave && (method === "POST" || method === "PATCH")) {
        const { status, error_code } = options.refuseSave;
        return route.fulfill({ status, json: refusal(status, error_code) });
      }
      if (method === "POST") {
        endpoints.push(
          aiScanEndpoint({
            ...(body as object),
            id: "endpoint-new",
            measured: false,
            status: "unchecked",
            checked_at: null,
          }),
        );
        return route.fulfill({ status: 201, json: { id: "endpoint-new" } });
      }
      const id = rest.slice(1);
      const at = endpoints.findIndex((e) => e["id"] === id);
      if (method === "DELETE" && at >= 0) endpoints.splice(at, 1);
      if (method === "PATCH" && at >= 0) {
        endpoints[at] = { ...endpoints[at], ...(body as object) };
      }
      return route.fulfill({ json: {} });
    },
  );
  return routes;
}
