import { formatShortDate } from "@/utils/dateUtils";

// Copies of the API's AI scan endpoint enums; the umbrella type-sync check fails CI when a value is missing.
/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanEndpointKind {
  OLLAMA = "ollama",
  ANTHROPIC = "anthropic",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanEndpointStatus {
  UNCHECKED = "unchecked",
  OK = "ok",
  FAILING = "failing",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanConsentState {
  GIVEN = "given",
  WITHDRAWN = "withdrawn",
  NEEDS_RENEWAL = "needs_renewal",
  MISSING = "missing",
}

/** Where Anthropic endpoints send requests unless another base URL was saved. */
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

/** True for an endpoint on a hosted provider, which needs consent. */
export const isHosted = (e: { kind: AiScanEndpointKind }): boolean =>
  e.kind === AiScanEndpointKind.ANTHROPIC;

/** "Consent by <admin> on <date>", as the card, start dialog and Details tab say it. */
export function consentBy(c: {
  given_by: string | null;
  given_on: string;
}): string {
  return `Consent by ${c.given_by ?? "a former member"} on ${formatShortDate(c.given_on)}`;
}

/** One ADMIN's consent to send code to a hosted endpoint. */
interface AiScanConsent {
  id: string;
  given_by: string | null;
  given_on: string;
  provider: AiScanEndpointKind;
  model: string;
  base_url: string;
  text_version: number;
  text_hash: string;
  withdrawn_on: string | null;
  withdrawn_by: string | null;
}

/** The consent screen's text for one model and base URL. */
export interface AiScanConsentText {
  version: number;
  hash: string;
  sections: { heading: string; body: string }[];
  checkbox: string;
  terms_url: string;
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
  base_url?: string;
  // MODERATOR and up, Anthropic only
  consent_state?: AiScanConsentState;
  consent?: AiScanConsent | null;
  // ADMIN and up
  context_length?: number | null;
  max_concurrent_scans?: number;
  created_on?: string;
  // ADMIN and up, Anthropic only: the key itself is never sent back
  api_key_last4?: string | null;
  price_table?: PriceTable | null;
  max_cost_per_scan_usd?: number | null;
}

/** USD per million tokens; cache_write is the 1-hour prompt cache write. */
export interface PriceTable {
  input: number;
  output: number;
  cache_write: number;
  cache_read: number;
}

/** The release-shipped prices that prefill the Anthropic form. */
export interface AnthropicPrices {
  default_model: string;
  models: Record<string, PriceTable>;
}

/** What an ADMIN saves or verifies; which fields apply depends on the kind. */
export interface AiScanEndpointFields {
  name: string;
  kind: AiScanEndpointKind;
  model: string;
  max_concurrent_scans: number;
  base_url?: string;
  // Ollama
  context_length?: number;
  // Anthropic; api_key is left out to keep the stored key
  api_key?: string;
  price_table?: PriceTable;
  max_cost_per_scan_usd?: number;
  // Verify only: the saved endpoint whose stored key to use
  endpoint_id?: string;
  // Anthropic: the consent a save that changes where code goes needs
  consent?: { authorized: boolean; text_version: number };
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
export function preflightSummary(
  result: PreflightResult,
  kind: AiScanEndpointKind = AiScanEndpointKind.OLLAMA,
): string {
  if (!result.ok) return result.error ?? "The check failed";
  if (kind === AiScanEndpointKind.ANTHROPIC) {
    return "Anthropic accepted the key and serves the model";
  }
  const version = result.version ? `Ollama ${result.version}` : "Ollama";
  return result.context_length === null
    ? `${version} answered`
    : `${version} serves ${result.context_length} tokens of context`;
}
