import {
  AiScanConsentState,
  type AiScanEndpoint,
  type AiScanEndpointFields,
  AiScanEndpointStatus,
  consentBy,
  isHosted,
} from "./ai-scan-endpoint.entity";

// What each consent state says, in the start dialog and on the card.
const CONSENT_PROBLEM: Record<AiScanConsentState, string | null> = {
  [AiScanConsentState.GIVEN]: null,
  [AiScanConsentState.WITHDRAWN]: "consent withdrawn",
  [AiScanConsentState.NEEDS_RENEWAL]: "consent needs renewing",
  [AiScanConsentState.MISSING]: "no consent given",
};

const problemOf = (e: AiScanEndpoint): string | null =>
  CONSENT_PROBLEM[e.consent_state ?? AiScanConsentState.MISSING];

const capitalized = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** The start dialog's line saying where the project's code goes. */
export function destinationNotice(e: AiScanEndpoint): string {
  if (!isHosted(e)) return `Code is sent to ${e.base_url ?? "the endpoint"}`;
  const base = `Code from this project will be sent to Anthropic (${e.model}).`;
  const c = e.consent;
  if (e.consent_state !== AiScanConsentState.GIVEN || !c) return base;
  return `${base} ${consentBy(c)}.`;
}

/** Why the start dialog disables an endpoint, or null when scans may start on it. */
export function blockedReason(
  e: AiScanEndpoint,
  hostedAllowed: boolean,
): string | null {
  if (e.status === AiScanEndpointStatus.FAILING) {
    return `failing, ${e.status_error ?? "check failed"}`;
  }
  if (!isHosted(e)) return null;
  if (!hostedAllowed) return "not allowed for this project";
  return problemOf(e);
}

/** The settings card's consent line for a hosted endpoint; null for a local one. */
export function consentLine(e: AiScanEndpoint): string | null {
  if (!isHosted(e)) return null;
  const problem = problemOf(e);
  if (problem) return capitalized(problem);
  const c = e.consent;
  if (!c) return "Consent given";
  return `${consentBy(c)} (text version ${c.text_version}, ${c.text_hash.slice(0, 8)})`;
}

/** Whether saving these values needs consent: a new hosted endpoint, or one re-pointed. */
export function needsConsent(
  saved: AiScanEndpoint | null,
  fields: AiScanEndpointFields,
): boolean {
  if (!isHosted(fields)) return false;
  if (!saved || !isHosted(saved)) return true;
  const baseUrl = fields.base_url ?? saved.base_url;
  return fields.model !== saved.model || baseUrl !== saved.base_url;
}
