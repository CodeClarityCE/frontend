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
  found_again: false,
  is_new: true,
  explanation:
    "The route is open to @everyone since @Public() is set, and q is put in a <b> query.",
  source_to_sink: [
    { file: "src/routes/orders.ts", line: 30, note: "req.query.q is read" },
    { file: "src/db/orders.ts", line: 12, note: null },
  ],
  citations: [
    {
      file: "src/db/orders.ts",
      start_line: 12,
      end_line: 12,
      lines: ["db.query(`SELECT ${q}`);"],
      flag: null,
    },
    {
      file: "src/db/orders.ts",
      start_line: 90,
      end_line: 90,
      lines: ["not in the source"],
      flag: "quoted lines not found",
    },
  ],
  advice: {
    attacker: "Anyone, without an account.",
    impact: "They read every order.",
    fix: "Pass q as a parameter to db.query().",
    test: "Search for a quote character and expect no error.",
  },
  verifier: { summary: "q reaches the SQL text.", reason: "Long reason." },
  how_found: { slice: null, hypothesis: null, pass: null, verifier: null },
  ticket: null,
  reviews: [],
};

describe("findingIssueMarkdown", () => {
  it("has what a developer needs to fix it, without unmatched quotes", () => {
    const base = "https://github.com/o/r/blob/abc/";
    expect(
      findingIssueMarkdown(finding, {
        findingUrl: "https://cc.example/project/p/ai-scans/s/findings/F3",
        linkBase: base,
        commit: "abc",
      }),
    ).toBe(
      [
        "## AI scan finding F3: Order search builds SQL from the query string",
        "",
        `**Location:** [\`src/routes/orders.ts:42\`](${base}src/routes/orders.ts#L42)`,
        "**Scanned commit:** `abc`",
        "**Weakness:** SQL Injection (CWE-89), A03: Injection",
        "**Estimated severity:** high (confidence medium)",
        "",
        "### Who can attack",
        "",
        "Anyone, without an account.",
        "",
        "### Impact",
        "",
        "They read every order.",
        "",
        "### Explanation",
        "",
        "The route is open to `@everyone` since `@Public()` is set, and q is put in a &lt;b> query.",
        "",
        "### Code",
        "",
        `[\`src/db/orders.ts:12\`](${base}src/db/orders.ts#L12)`,
        "",
        "```ts",
        "db.query(`SELECT ${q}`);",
        "```",
        "",
        "### Suggested fix",
        "",
        "Pass q as a parameter to `db.query()`.",
        "",
        "This fix comes from a language model and was not tried.",
        "",
        "### Test to add",
        "",
        "Search for a quote character and expect no error.",
        "",
        "### Source to sink",
        "",
        `1. [\`src/routes/orders.ts:30\`](${base}src/routes/orders.ts#L30) req.query.q is read`,
        `2. [\`src/db/orders.ts:12\`](${base}src/db/orders.ts#L12)`,
        "",
        "**Verifier:** q reaches the SQL text.",
        "",
        "Reported by a CodeClarity AI scan (preview); it is a suggestion from a language model and needs review: https://cc.example/project/p/ai-scans/s/findings/F3",
      ].join("\n"),
    );
  });

  it("fences code that holds a fence of its own", () => {
    const text = findingIssueMarkdown(
      {
        ...finding,
        citations: [{ ...finding.citations[0]!, lines: ["```", "x"] }],
      },
      { findingUrl: "https://cc.example/f", linkBase: null, commit: null },
    );
    expect(text).toContain("````ts\n```\nx\n````");
  });

  it("keeps the model's text from adding links or leaving a code span", () => {
    const text = findingIssueMarkdown(
      {
        ...finding,
        explanation:
          "See [the fix](https://evil.example) and ![x](https://evil.example/x.png).",
        source_to_sink: [
          { file: "src/a`[x](https://evil.example)`.ts", line: 3, note: null },
        ],
      },
      {
        findingUrl: "https://cc.example/f",
        linkBase: "https://github.com/o/r/blob/c0ffee/",
        commit: null,
      },
    );
    // Outside a code span, every bracket before the link is escaped.
    const prose = text.replaceAll(/`[^`\n]*`/g, "");
    expect(prose).not.toMatch(/(?<!\\)\]\(https:\/\/evil/);
    expect(text).toContain("\\[the fix\\](https://evil.example)");
    expect(text).toContain("1. `src/a'[x](https://evil.example)'.ts:3`");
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
        explanation: null,
        citations: [],
        advice: null,
        source_to_sink: [],
        verifier: null,
      },
      { findingUrl: "https://cc.example/f", linkBase: null, commit: null },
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
