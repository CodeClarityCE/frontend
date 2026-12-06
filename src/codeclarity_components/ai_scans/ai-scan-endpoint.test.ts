import { describe, expect, it } from "vitest";

import { preflightSummary } from "./ai-scan-endpoint.entity";

describe("preflightSummary", () => {
  it("names the version and the context served", () => {
    expect(
      preflightSummary({
        ok: true,
        error: null,
        version: "0.13.1",
        context_length: 131072,
      }),
    ).toBe("Ollama 0.13.1 serves 131072 tokens of context");
  });

  it("gives the error of a failed check", () => {
    expect(
      preflightSummary({
        ok: false,
        error: "Ollama has no model qwen",
        version: null,
        context_length: null,
      }),
    ).toBe("Ollama has no model qwen");
  });

  it("says the endpoint answered when it reports no context", () => {
    expect(
      preflightSummary({
        ok: true,
        error: null,
        version: null,
        context_length: null,
      }),
    ).toBe("Ollama answered");
  });
});
