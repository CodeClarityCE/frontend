import { describe, expect, it } from "vitest";

import { AiScanEndpointKind } from "./ai-scan-endpoint.entity";
import {
  endpointFields,
  type EndpointForm,
  pricesForm,
} from "./ai-scan-endpoint-form";

const hosted = (overrides: Partial<EndpointForm> = {}): EndpointForm => ({
  kind: AiScanEndpointKind.ANTHROPIC,
  name: " Hosted Claude ",
  baseUrl: "",
  model: "claude-opus-5-5",
  contextLength: "131072",
  maxScans: "4",
  apiKey: " sk-ant-typed ",
  prices: pricesForm({ input: 4, output: 20, cache_write: 8, cache_read: 0.2 }),
  maxCost: "25",
  ...overrides,
});

describe("endpointFields for Anthropic", () => {
  it("sends the key, price table, cap and concurrency, without Ollama fields", () => {
    expect(endpointFields(hosted(), false)).toEqual({
      data: {
        name: "Hosted Claude",
        kind: "anthropic",
        model: "claude-opus-5-5",
        base_url: "https://api.anthropic.com",
        api_key: "sk-ant-typed",
        price_table: { input: 4, output: 20, cache_write: 8, cache_read: 0.2 },
        max_cost_per_scan_usd: 25,
        max_concurrent_scans: 4,
      },
    });
  });

  it("sends a typed base URL, such as an egress proxy, else Anthropic's", () => {
    expect(
      endpointFields(
        hosted({ baseUrl: " https://proxy.corp/anthropic " }),
        false,
      ),
    ).toMatchObject({ data: { base_url: "https://proxy.corp/anthropic" } });
    expect(endpointFields(hosted({ baseUrl: "  " }), true)).toMatchObject({
      data: { base_url: "https://api.anthropic.com" },
    });
  });

  it("takes the numbers a number input gives once typed in", () => {
    // Vue's v-model turns a typed number input's value into a number.
    const typed = hosted({
      maxCost: 40 as unknown as string,
      prices: {
        input: 3,
        output: 15,
        cache_write: 6,
        cache_read: 0.3,
      } as unknown as EndpointForm["prices"],
    });
    expect(endpointFields(typed, true)).toMatchObject({
      data: {
        max_cost_per_scan_usd: 40,
        price_table: { input: 3, output: 15, cache_write: 6, cache_read: 0.3 },
      },
    });
  });

  it("needs a key when adding, and keeps the stored one when editing with none typed", () => {
    expect(endpointFields(hosted({ apiKey: "" }), false)).toEqual({
      error: "Name, model, API key and maximum cost per scan are required.",
    });
    const edited = endpointFields(
      hosted({ apiKey: "" }),
      true,
      "https://api.anthropic.com",
    );
    expect("data" in edited && "api_key" in edited.data).toBe(false);
  });

  it("needs the key again when editing moves the endpoint to another base URL", () => {
    expect(
      endpointFields(
        hosted({ apiKey: "", baseUrl: "https://elsewhere.example" }),
        true,
        "https://api.anthropic.com",
      ),
    ).toEqual({
      error:
        "Enter the API key again: a stored key is only sent to the base URL it was saved with.",
    });
    expect(
      endpointFields(
        hosted({ baseUrl: "https://elsewhere.example" }),
        true,
        "https://api.anthropic.com",
      ),
    ).toMatchObject({ data: { api_key: "sk-ant-typed" } });
  });

  it("needs a positive cost cap and every price", () => {
    expect(endpointFields(hosted({ maxCost: "0" }), false)).toHaveProperty(
      "error",
    );
    expect(
      endpointFields(
        hosted({ prices: { ...hosted().prices, cache_read: "" } }),
        false,
      ),
    ).toEqual({
      error: "Enter every price, in USD per million tokens.",
    });
  });
});

describe("endpointFields for Ollama", () => {
  it("keeps the Ollama fields and sends no hosted ones", () => {
    expect(
      endpointFields(
        hosted({
          kind: AiScanEndpointKind.OLLAMA,
          baseUrl: "http://ollama.lan:11434",
          model: "qwen4-35b-a3b-scan:128k",
          maxScans: "1",
        }),
        false,
      ),
    ).toEqual({
      data: {
        name: "Hosted Claude",
        kind: "ollama",
        base_url: "http://ollama.lan:11434",
        model: "qwen4-35b-a3b-scan:128k",
        context_length: 131072,
        max_concurrent_scans: 1,
      },
    });
  });
});
