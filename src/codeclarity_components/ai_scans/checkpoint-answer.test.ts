import { describe, expect, it } from "vitest";

import type { AiScanCheckpoint } from "./ai-scan.entity";
import {
  answerRows,
  buildDecision,
  startingChoices,
  whyEvidence,
} from "./checkpoint-answer";

type View = AiScanCheckpoint["view"];

function view(kind: string, items: View["items"], extra = {}): View {
  return {
    seq: 2,
    kind,
    items,
    slices: [{ id: "S1", title: "HTTP server" }],
    catalog: ["injection"],
    progress: {},
    ...extra,
  };
}

const triage = view("triage", [
  { id: "H1", type: "hypothesis", summary: "Admin route skips the role check" },
  {
    id: "H2",
    type: "hypothesis",
    summary: "Admin route skips the role check again",
    overlap: ["= H1"],
    suggestion: { action: "reject", rule: "same slice and focus as H1" },
  },
]);

describe("buildDecision", () => {
  it("sends every suggestion marked suggested when nothing changed", () => {
    expect(buildDecision(triage, startingChoices(triage))).toEqual({
      kind: "triage",
      reject: ["H2"],
      marks: { H1: "suggested", H2: "suggested" },
    });
  });
});

describe("buildDecision overrides", () => {
  it("marks a changed row typed", () => {
    const choices = { ...startingChoices(triage), H1: "reject", H2: "accept" };
    expect(buildDecision(triage, choices)).toEqual({
      kind: "triage",
      accept: ["H2"],
      reject: ["H1"],
      marks: { H1: "typed", H2: "typed" },
    });
  });

  it("answers an iteration checkpoint for the hypothesis being iterated only", () => {
    const iteration = view(
      "iteration",
      [
        {
          id: "H1",
          type: "hypothesis",
          summary: "Admin route skips the role check",
          suggestion: { action: "continue", rule: "first pass" },
        },
        { id: "F1", type: "finding", summary: "Role check missing" },
        { id: "H3", type: "hypothesis", summary: "Login has no rate limit" },
      ],
      { hypothesis: "H1", pass: 1, passMax: 3 },
    );
    expect(buildDecision(iteration, startingChoices(iteration))).toEqual({
      kind: "iteration",
      action: "continue",
      marks: { H1: "suggested" },
    });
    expect(buildDecision(iteration, { H1: "stop-all" })).toEqual({
      kind: "iteration",
      action: "stop-all",
      marks: { H1: "typed" },
    });
  });

  it("accepts findings as Confirmed and rejects them as False positive", () => {
    const findings = view("findings", [
      {
        id: "F1",
        type: "finding",
        summary: "SQL from the query",
        suggestion: {
          action: "accept",
          rule: "verifier confirmed, citations clean",
        },
      },
      {
        id: "F2",
        type: "finding",
        summary: "Path joins a file name",
        suggestion: { action: "reject", rule: "verifier refuted" },
      },
      { id: "F4", type: "finding", summary: "Cited lines not found" },
    ]);
    expect(buildDecision(findings, startingChoices(findings))).toEqual({
      kind: "findings",
      accepted: ["F1"],
      rejected: ["F2"],
      marks: { F1: "suggested", F2: "suggested", F4: "suggested" },
    });
    expect(
      buildDecision(findings, { ...startingChoices(findings), F4: "reject" })
        .rejected,
    ).toEqual(["F2", "F4"]);
  });

  it("removes slices and adds a slice for a suggested coverage gap", () => {
    const recon = view("recon", [
      {
        id: "S1",
        type: "slice",
        summary: "HTTP server",
        entryPoints: "src/server.ts",
      },
      { id: "S2", type: "slice", summary: "Jobs", entryPoints: "src/jobs.ts" },
      {
        id: "C1",
        type: "gap",
        kind: "route",
        summary: "route in src/lib/admin.ts is in no slice",
        entryPoints: "src/lib/admin.ts",
        suggestion: {
          action: "add",
          rule: "entry point in no slice (semgrep)",
        },
      },
    ]);
    expect(buildDecision(recon, startingChoices(recon))).toEqual({
      kind: "recon",
      add: [
        {
          title: "Entry point src/lib/admin.ts",
          entryPoints: ["src/lib/admin.ts"],
        },
      ],
      marks: { S1: "suggested", S2: "suggested", C1: "suggested" },
    });
    expect(
      buildDecision(recon, { S1: "keep", S2: "remove", C1: "none" }),
    ).toEqual({
      kind: "recon",
      remove: ["S2"],
      marks: { S1: "suggested", S2: "typed", C1: "typed" },
    });
  });
});

describe("answerRows", () => {
  it("puts suggestions first, then severity and confidence", () => {
    const rows = answerRows(
      view("findings", [
        {
          id: "F1",
          type: "finding",
          summary: "a",
          severity: "low",
          confidence: "high",
        },
        {
          id: "F2",
          type: "finding",
          summary: "b",
          severity: "high",
          confidence: "low",
        },
        {
          id: "F3",
          type: "finding",
          summary: "c",
          severity: "high",
          confidence: "high",
        },
        {
          id: "F4",
          type: "finding",
          summary: "d",
          severity: "low",
          suggestion: { action: "reject", rule: "verifier refuted" },
        },
      ]),
    );
    expect(rows.map((r) => r.item.id)).toEqual(["F4", "F3", "F2", "F1"]);
  });

  it("folds rule duplicates under their original", () => {
    const rows = answerRows(triage);
    expect(rows.map((r) => r.item.id)).toEqual(["H1"]);
    expect(rows[0]!.duplicates.map((r) => r.item.id)).toEqual(["H2"]);
  });

  it("offers each kind's actions and names the suggestion's rule", () => {
    const [row] = answerRows(
      view("findings", [
        {
          id: "F1",
          type: "finding",
          summary: "SQL from the query",
          suggestion: {
            action: "accept",
            rule: "verifier confirmed, citations clean",
          },
        },
      ]),
    );
    expect(row!.options).toEqual([
      { value: "none", label: "Leave unreviewed" },
      { value: "accept", label: "Accept: Confirmed" },
      { value: "reject", label: "Reject: False positive" },
    ]);
    expect(row!.caption).toBe("verifier confirmed, citations clean");
  });

  it("asks only about the iterated hypothesis at an iteration checkpoint", () => {
    const rows = answerRows(
      view(
        "iteration",
        [
          {
            id: "H1",
            type: "hypothesis",
            summary: "x",
            suggestion: { action: "continue", rule: "first pass" },
          },
          { id: "H3", type: "hypothesis", summary: "y" },
        ],
        { hypothesis: "H1" },
      ),
    );
    expect(rows.map((r) => r.options.map((o) => o.value))).toEqual([
      ["continue", "stop", "stop-all"],
      [],
    ]);
  });
});

describe("whyEvidence", () => {
  it("reads a finding's explanation, path and citations with their flags", () => {
    expect(
      whyEvidence({
        explanation: "q reaches the SQL text",
        sourceToSink: [
          { file: "src/routes/orders.ts", line: 30, description: "q is read" },
        ],
        citations: [
          {
            file: "src/db/orders.ts",
            startLine: 11,
            endLine: 12,
            quote: "a\nb",
          },
        ],
        citationFlags: [{ citation: 0, flag: "quote-mismatch", detail: "x" }],
      }),
    ).toEqual({
      explanation: "q reaches the SQL text",
      description: null,
      entryPoints: [],
      sourceToSink: [
        { file: "src/routes/orders.ts", line: 30, note: "q is read" },
      ],
      citations: [
        {
          file: "src/db/orders.ts",
          start_line: 11,
          end_line: 12,
          lines: ["a", "b"],
          flag: "quoted lines not found",
        },
      ],
    });
  });

  it("is empty when the item has no why", () => {
    expect(whyEvidence(undefined)).toEqual({
      explanation: null,
      description: null,
      entryPoints: [],
      sourceToSink: [],
      citations: [],
    });
  });
});
