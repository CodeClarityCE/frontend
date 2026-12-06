import { formatShortDate } from "@/utils/dateUtils";

import {
  AiScanConsentState,
  type AiScanEndpoint,
  type AiScanEndpointFields,
  AiScanEndpointKind,
  AiScanEndpointStatus,
} from "./ai-scan-endpoint.entity";

/** Where Anthropic endpoints send requests unless another base URL was saved. */
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

const isHosted = (e: { kind: AiScanEndpointKind }): boolean =>
  e.kind === AiScanEndpointKind.ANTHROPIC;

/** The start dialog's line saying where the project's code goes. */
export function destinationNotice(e: AiScanEndpoint): string {
  if (!isHosted(e)) return `Code is sent to ${e.base_url ?? "the endpoint"}`;
  const base = `Code from this project will be sent to Anthropic (${e.model}).`;
  const c = e.consent;
  if (e.consent_state !== AiScanConsentState.GIVEN || !c) return base;
  return `${base} Consent given by ${c.given_by ?? "a former member"} on ${formatShortDate(c.given_on)}.`;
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
  switch (e.consent_state) {
    case AiScanConsentState.GIVEN:
      return null;
    case AiScanConsentState.WITHDRAWN:
      return "consent withdrawn";
    case AiScanConsentState.NEEDS_RENEWAL:
      return "consent needs renewing";
    default:
      return "no consent given";
  }
}

/** The settings card's consent line for a hosted endpoint; null for a local one. */
export function consentLine(e: AiScanEndpoint): string | null {
  if (!isHosted(e)) return null;
  const c = e.consent;
  switch (e.consent_state) {
    case AiScanConsentState.WITHDRAWN:
      return "Consent withdrawn";
    case AiScanConsentState.NEEDS_RENEWAL:
      return "Consent needs renewing";
    case AiScanConsentState.GIVEN:
      if (c) {
        return `Consent by ${c.given_by ?? "a former member"} on ${formatShortDate(c.given_on)} (text version ${c.text_version}, ${c.text_hash.slice(0, 8)})`;
      }
      return "Consent given";
    default:
      return "No consent given";
  }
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
