import {
  type AiScanEndpointFields,
  AiScanEndpointKind,
  ANTHROPIC_BASE_URL,
  MIN_CONTEXT_LENGTH,
  type PriceTable,
} from "./ai-scan-endpoint.entity";

type PriceKey = keyof PriceTable;

/** The endpoint dialog's inputs, as typed. */
export interface EndpointForm {
  kind: AiScanEndpointKind;
  name: string;
  baseUrl: string;
  model: string;
  contextLength: string;
  maxScans: string;
  apiKey: string;
  prices: Record<PriceKey, string>;
  maxCost: string;
}

const PRICE_KEYS: PriceKey[] = ["input", "output", "cache_write", "cache_read"];

// A typed number input holds a number, not text, so read either.
const text = (value: string | number): string => String(value).trim();

/** A price table as the form's text inputs; empty when there is none. */
export function pricesForm(
  table: PriceTable | null | undefined,
): Record<PriceKey, string> {
  const out = { input: "", output: "", cache_write: "", cache_read: "" };
  for (const k of PRICE_KEYS) if (table) out[k] = String(table[k]);
  return out;
}

/**
 * Checks the form and builds what the API takes. When editing an Anthropic endpoint, an empty
 * key keeps the stored one, which only goes to the base URL it was saved with.
 */
export function endpointFields(
  form: EndpointForm,
  editing: boolean,
  savedBaseUrl: string | null = null,
): { data: AiScanEndpointFields } | { error: string } {
  const name = form.name.trim();
  const model = form.model.trim();
  const scans = Number(form.maxScans);
  if (form.kind === AiScanEndpointKind.ANTHROPIC) {
    const key = form.apiKey.trim();
    const cap = Number(form.maxCost);
    if (!name || !model || (!key && !editing) || text(form.maxCost) === "") {
      return {
        error: "Name, model, API key and maximum cost per scan are required.",
      };
    }
    const baseUrl = form.baseUrl.trim() || ANTHROPIC_BASE_URL;
    if (!key && editing && baseUrl !== savedBaseUrl) {
      return {
        error:
          "Enter the API key again: a stored key is only sent to the base URL it was saved with.",
      };
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      return { error: "The maximum cost per scan must be more than $0." };
    }
    const prices = {} as PriceTable;
    for (const k of PRICE_KEYS) {
      const typed = text(form.prices[k]);
      const n = Number(typed);
      if (typed === "" || !Number.isFinite(n) || n < 0) {
        return { error: "Enter every price, in USD per million tokens." };
      }
      prices[k] = n;
    }
    if (!Number.isInteger(scans) || scans < 1 || scans > 16) {
      return { error: "Scans at once must be a whole number from 1 to 16." };
    }
    return {
      data: {
        name,
        kind: AiScanEndpointKind.ANTHROPIC,
        model,
        // Empty means Anthropic's own; an egress proxy goes here.
        base_url: baseUrl,
        ...(key ? { api_key: key } : {}),
        price_table: prices,
        max_cost_per_scan_usd: cap,
        max_concurrent_scans: scans,
      },
    };
  }
  const ctx = Number(form.contextLength);
  if (!name || !form.baseUrl.trim() || !model) {
    return { error: "Name, base URL and model tag are required." };
  }
  if (!Number.isInteger(ctx) || ctx < MIN_CONTEXT_LENGTH) {
    return {
      error: `The context length must be at least ${MIN_CONTEXT_LENGTH} tokens.`,
    };
  }
  if (!Number.isInteger(scans) || scans < 1 || scans > 16) {
    return { error: "Scans at once must be a whole number from 1 to 16." };
  }
  return {
    data: {
      name,
      kind: AiScanEndpointKind.OLLAMA,
      base_url: form.baseUrl.trim(),
      model,
      context_length: ctx,
      max_concurrent_scans: scans,
    },
  };
}
