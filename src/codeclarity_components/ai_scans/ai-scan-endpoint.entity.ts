// Copies of the API's AI scan endpoint enums; the umbrella type-sync check fails CI when a value is missing.
/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanEndpointKind {
  OLLAMA = "ollama",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanEndpointStatus {
  UNCHECKED = "unchecked",
  OK = "ok",
  FAILING = "failing",
}

/** A model endpoint of the organization; fields past `measured` depend on the reader's role. */
export interface AiScanEndpoint {
  id: string;
  name: string;
  kind: AiScanEndpointKind;
  model: string;
  measured: boolean;
  // MODERATOR and up
  status?: AiScanEndpointStatus;
  status_error?: string | null;
  checked_at?: string | null;
  // ADMIN and up
  base_url?: string;
  context_length?: number | null;
  max_concurrent_scans?: number;
  created_on?: string;
}

/** What an ADMIN saves or verifies. */
export interface AiScanEndpointFields {
  name: string;
  kind: AiScanEndpointKind;
  base_url: string;
  model: string;
  context_length: number;
  max_concurrent_scans: number;
}

/** The outcome of verify or Test connection. */
export interface PreflightResult {
  ok: boolean;
  error: string | null;
  version: string | null;
  context_length: number | null;
  checked_at?: string;
}

export const AI_SCAN_ENDPOINT_STATUS_LABELS: Record<
  AiScanEndpointStatus,
  string
> = {
  [AiScanEndpointStatus.UNCHECKED]: "Not checked",
  [AiScanEndpointStatus.OK]: "OK",
  [AiScanEndpointStatus.FAILING]: "Failing",
};

/** The smallest context an Ollama endpoint must serve. */
export const MIN_CONTEXT_LENGTH = 131072;

/** One line saying what a preflight found. */
export function preflightSummary(result: PreflightResult): string {
  if (!result.ok) return result.error ?? "The check failed";
  const version = result.version ? `Ollama ${result.version}` : "Ollama";
  return result.context_length === null
    ? `${version} answered`
    : `${version} serves ${result.context_length} tokens of context`;
}
