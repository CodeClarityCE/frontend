import { describe, expect, it } from "vitest";

import { type FindingDetail, FindingReviewState } from "./ai-scan.entity";
import { findingIssueMarkdown } from "./finding-issue";

const finding: FindingDetail = {
  id: "finding-3",
  key: "F3",
  also: [],
  summary: "Order search builds SQL from the query string",
  severity: "high",
  confidence: "medium",
  cwe: "CWE-89",
  weakness: "SQL Injection",
  owasp: "A03: Injection",
  file: "src/routes/orders.ts",
  line: 42,
  verdict: "accepted",
  unverified: false,
  verifier_summary: "q reaches the SQL text.",
  citation_flags: [],
  overlap: [],
  review_state: FindingReviewState.UNREVIEWED,
  review_expires_on: null,
  carried_from_scan_on: null,
  is_new: true,
  explanation: "Not part of the issue.",
  source_to_sink: [
    { file: "src/routes/orders.ts", line: 30, note: "req.query.q is read" },
    { file: "src/db/orders.ts", line: 12, note: null },
  ],
  citations: [],
  verifier: { summary: "q reaches the SQL text.", reason: "Long reason." },
  how_found: { slice: null, hypothesis: null, pass: null, verifier: null },
  reviews: [],
};

describe("findingIssueMarkdown", () => {
  it("writes the summary, location, steps, verifier summary and link", () => {
    expect(
      findingIssueMarkdown(finding, {
        findingUrl: "https://cc.example/project/p/ai-scans/s/findings/F3",
        locationUrl: "https://github.com/o/r/blob/abc/src/routes/orders.ts#L42",
      }),
    ).toBe(
      [
        "## AI scan finding F3: Order search builds SQL from the query string",
        "",
        "**Location:** [`src/routes/orders.ts:42`](https://github.com/o/r/blob/abc/src/routes/orders.ts#L42)",
        "**Weakness:** SQL Injection (CWE-89), A03: Injection",
        "**Estimated severity:** high (confidence medium)",
        "",
        "### Source to sink",
        "",
        "1. `src/routes/orders.ts:30` req.query.q is read",
        "2. `src/db/orders.ts:12`",
        "",
        "**Verifier:** q reaches the SQL text.",
        "",
        "Reported by a CodeClarity AI scan (preview); it is a suggestion from a language model and needs review: https://cc.example/project/p/ai-scans/s/findings/F3",
      ].join("\n"),
    );
  });

  it("leaves out what the finding lacks", () => {
    const text = findingIssueMarkdown(
      {
        ...finding,
        summary: null,
        file: null,
        line: null,
        cwe: null,
        weakness: null,
        owasp: null,
        severity: null,
        source_to_sink: [],
        verifier: null,
      },
      { findingUrl: "https://cc.example/f", locationUrl: null },
    );
    expect(text).toBe(
      [
        "## AI scan finding F3: (no summary)",
        "",
        "Reported by a CodeClarity AI scan (preview); it is a suggestion from a language model and needs review: https://cc.example/f",
      ].join("\n"),
    );
  });
});
