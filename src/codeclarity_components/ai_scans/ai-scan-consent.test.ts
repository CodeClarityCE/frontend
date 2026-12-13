import { describe, expect, it } from "vitest";

import {
  blockedReason,
  consentLine,
  destinationNotice,
  needsConsent,
} from "./ai-scan-consent";
import {
  AiScanConsentState,
  type AiScanEndpoint,
  AiScanEndpointKind,
  AiScanEndpointStatus,
} from "./ai-scan-endpoint.entity";

const consent = {
  id: "c1",
  given_by: "Ada Admin",
  given_on: "2026-11-02T10:00:00.000Z",
  provider: AiScanEndpointKind.ANTHROPIC,
  model: "claude-opus-5-5",
  base_url: "https://api.anthropic.com",
  text_version: 1,
  text_hash: "ab".repeat(32),
  withdrawn_on: null,
  withdrawn_by: null,
};

const hosted = (over: Partial<AiScanEndpoint> = {}): AiScanEndpoint => ({
  id: "e1",
  name: "Claude",
  kind: AiScanEndpointKind.ANTHROPIC,
  model: "claude-opus-5-5",
  measured: false,
  status: AiScanEndpointStatus.OK,
  base_url: "https://api.anthropic.com",
  consent_state: AiScanConsentState.GIVEN,
  consent,
  ...over,
});

const local = (over: Partial<AiScanEndpoint> = {}): AiScanEndpoint => ({
  id: "e2",
  name: "Lab",
  kind: AiScanEndpointKind.OLLAMA,
  model: "qwen4-35b-a3b-scan:128k",
  measured: true,
  status: AiScanEndpointStatus.OK,
  base_url: "http://ollama.lan:11434",
  ...over,
});

describe("destinationNotice", () => {
  it("names the provider, model and who consented for a hosted endpoint", () => {
    expect(destinationNotice(hosted())).toBe(
      "Code from this project will be sent to Anthropic (claude-opus-5-5). Consent by Ada Admin on Nov 2, 2026.",
    );
  });

  it("says where code goes for a local endpoint", () => {
    expect(destinationNotice(local())).toBe(
      "Code is sent to http://ollama.lan:11434",
    );
  });
});

describe("blockedReason", () => {
  it("lets a consented hosted endpoint and a local one start", () => {
    expect(blockedReason(hosted(), true)).toBeNull();
    expect(blockedReason(local(), false)).toBeNull();
  });

  it("keeps hosted endpoints off a project that does not allow them", () => {
    expect(blockedReason(hosted(), false)).toBe("not allowed for this project");
  });

  it("disables a hosted endpoint whose consent is withdrawn, outdated or missing", () => {
    expect(
      blockedReason(
        hosted({ consent_state: AiScanConsentState.WITHDRAWN }),
        true,
      ),
    ).toBe("consent withdrawn");
    expect(
      blockedReason(
        hosted({ consent_state: AiScanConsentState.NEEDS_RENEWAL }),
        true,
      ),
    ).toBe("consent needs renewing");
    expect(
      blockedReason(
        hosted({ consent_state: AiScanConsentState.MISSING, consent: null }),
        true,
      ),
    ).toBe("no consent given");
  });

  it("gives a failing endpoint's error", () => {
    expect(
      blockedReason(
        local({
          status: AiScanEndpointStatus.FAILING,
          status_error: "Ollama has no model qwen",
        }),
        true,
      ),
    ).toBe("failing, Ollama has no model qwen");
  });
});

describe("consentLine", () => {
  it("says who consented, and the text version and hash for history", () => {
    expect(consentLine(hosted())).toBe(
      "Consent by Ada Admin on Nov 2, 2026 (text version 1, abababab)",
    );
  });

  it("flags a withdrawn or outdated consent", () => {
    expect(
      consentLine(hosted({ consent_state: AiScanConsentState.WITHDRAWN })),
    ).toBe("Consent withdrawn");
    expect(
      consentLine(hosted({ consent_state: AiScanConsentState.NEEDS_RENEWAL })),
    ).toBe("Consent needs renewing");
  });

  it("says nothing of consent for a local endpoint", () => {
    expect(consentLine(local())).toBeNull();
  });
});

describe("needsConsent", () => {
  const fields = {
    name: "Claude",
    kind: AiScanEndpointKind.ANTHROPIC,
    model: "claude-opus-5-5",
    max_concurrent_scans: 4,
  };

  it("asks for consent on a new hosted endpoint, not a local one", () => {
    expect(needsConsent(null, fields)).toBe(true);
    expect(
      needsConsent(null, { ...fields, kind: AiScanEndpointKind.OLLAMA }),
    ).toBe(false);
  });

  it("asks again when the kind or model changes, not for a cap or price edit", () => {
    expect(needsConsent(hosted(), { ...fields, max_concurrent_scans: 2 })).toBe(
      false,
    );
    expect(
      needsConsent(hosted(), { ...fields, model: "claude-sonnet-5-5" }),
    ).toBe(true);
    expect(needsConsent(local(), fields)).toBe(true);
  });
});
