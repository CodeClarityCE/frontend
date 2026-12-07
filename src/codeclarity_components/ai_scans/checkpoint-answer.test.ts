import { describe, expect, it } from "vitest";

import type { AiScanCheckpoint, CheckpointKind } from "./ai-scan.entity";
import {
  answerRows,
  buildDecision,
  investigated,
  isPickList,
  iterationItems,
  leftOut,
  NO_STEERING,
  pickGroups,
  startingChoices,
  steeringProblem,
  whyEvidence,
} from "./checkpoint-answer";

type View = AiScanCheckpoint["view"];

function view(kind: CheckpointKind, items: View["items"], extra = {}): View {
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
      marks: { H2: "suggested" },
    });
  });

  it("marks no row without a suggestion as suggested", () => {
    const d = buildDecision(triage, { ...startingChoices(triage), H1: "none" });
    expect(d.marks).not.toHaveProperty("H1");
  });

  it("sends marks even when nothing is decided", () => {
    const quiet = view("triage", [
      { id: "H1", type: "hypothesis", summary: "x" },
    ]);
    expect(buildDecision(quiet, startingChoices(quiet))).toEqual({
      kind: "triage",
      marks: {},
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

  it("marks the iterated hypothesis typed when it had no suggestion", () => {
    const bare = view(
      "iteration",
      [{ id: "H1", type: "hypothesis", summary: "x" }],
      { hypothesis: "H1" },
    );
    expect(buildDecision(bare, startingChoices(bare))).toEqual({
      kind: "iteration",
      action: "continue",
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
      marks: { F1: "suggested", F2: "suggested" },
    });
    const changed = buildDecision(findings, {
      ...startingChoices(findings),
      F4: "reject",
    });
    expect(changed.rejected).toEqual(["F2", "F4"]);
    expect(changed.marks).toEqual({
      F1: "suggested",
      F2: "suggested",
      F4: "typed",
    });
  });

  it("removes slices and leaves coverage gaps undecided", () => {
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
    expect(startingChoices(recon)).toEqual({ S1: "keep", S2: "keep" });
    expect(buildDecision(recon, startingChoices(recon))).toEqual({
      kind: "recon",
      marks: {},
    });
    expect(buildDecision(recon, { S1: "keep", S2: "remove" })).toEqual({
      kind: "recon",
      remove: ["S2"],
      marks: { S2: "typed" },
    });
    expect(answerRows(recon).find((r) => r.item.id === "C1")!.options).toEqual(
      [],
    );
  });
});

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
  ],
  { hypothesis: "H1", pass: 1, passMax: 3 },
);

describe("buildDecision steering", () => {
  it("sends added hypotheses with the triage decision", () => {
    const added = [
      { sliceId: "S1", attackFocus: "injection", reason: " Name reaches SQL " },
    ];
    expect(
      buildDecision(triage, startingChoices(triage), {
        ...NO_STEERING,
        added,
      }),
    ).toEqual({
      kind: "triage",
      reject: ["H2"],
      add: [
        { sliceId: "S1", attackFocus: "injection", reason: "Name reaches SQL" },
      ],
      marks: { H2: "suggested", "add:0": "typed" },
    });
  });

  it("redirects the iterated hypothesis, marked typed, on its slice unless another is picked", () => {
    const redirect = { sliceId: "", attackFocus: "injection", reason: "SQL" };
    expect(
      buildDecision(
        iteration,
        { H1: "redirect" },
        { ...NO_STEERING, redirect },
      ),
    ).toEqual({
      kind: "iteration",
      action: "redirect",
      redirect: { attackFocus: "injection", reason: "SQL" },
      marks: { H1: "typed", redirect: "typed" },
    });
    expect(
      buildDecision(
        iteration,
        { H1: "redirect" },
        { ...NO_STEERING, redirect: { ...redirect, sliceId: "S1" } },
      ).redirect,
    ).toEqual({ sliceId: "S1", attackFocus: "injection", reason: "SQL" });
  });

  it("leaves the redirect out when another action is picked", () => {
    const redirect = { sliceId: "", attackFocus: "injection", reason: "SQL" };
    expect(
      buildDecision(iteration, { H1: "stop" }, { ...NO_STEERING, redirect }),
    ).toEqual({ kind: "iteration", action: "stop", marks: { H1: "typed" } });
  });

  it("sends a guidance note per item that has one, aimed at the item's type", () => {
    const notes = { F1: " Also logged unescaped ", H1: "  " };
    const d = buildDecision(iteration, startingChoices(iteration), {
      ...NO_STEERING,
      notes,
    });
    expect(d.guidance).toEqual([
      { target: { kind: "finding", id: "F1" }, text: "Also logged unescaped" },
    ]);
    expect(d.marks).toEqual({ H1: "suggested", "guidance:0": "typed" });
  });
});

describe("a triage pick list", () => {
  const accept = { action: "accept", rule: "best on its slice" };
  const picks = view("triage", [
    {
      id: "H1",
      type: "hypothesis",
      summary: "a",
      severity: "low",
      suggestion: accept,
    },
    {
      id: "H2",
      type: "hypothesis",
      summary: "b",
      severity: "high",
      suggestion: accept,
    },
    { id: "H3", type: "hypothesis", summary: "c", severity: "high" },
    {
      id: "H4",
      type: "hypothesis",
      summary: "d",
      suggestion: { action: "reject", rule: "looks like the same issue as H1" },
    },
  ]);
  const start = startingChoices(picks);
  const ids = (choices: typeof start) =>
    Object.values(pickGroups(picks, choices)).map((g) => g.map((i) => i.id));

  it("groups what is investigated, open and suggested to skip, most severe first", () => {
    expect(ids(start)).toEqual([["H2", "H1"], ["H3"], ["H4"]]);
    expect(ids({ ...start, H1: "reject", H4: "accept" })).toEqual([
      ["H2", "H4"],
      ["H3", "H1"],
      [],
    ]);
  });

  it("sends exactly what is investigated", () => {
    expect(buildDecision(picks, start)).toEqual({
      kind: "triage",
      accept: ["H1", "H2"],
      reject: ["H4"],
      exact: true,
      marks: { H1: "suggested", H2: "suggested", H4: "suggested" },
    });
    expect(
      buildDecision(picks, { ...start, H1: leftOut(picks.items[0]!) }),
    ).toMatchObject({
      accept: ["H2"],
      reject: ["H1", "H4"],
      marks: { H1: "typed" },
    });
    // Picking one and taking it back leaves it undecided again.
    expect(leftOut(picks.items[2]!)).toBe("none");
  });

  it("needs one hypothesis, which may be an added one", () => {
    const none = { ...start, H1: "reject", H2: "reject" };
    expect(steeringProblem(picks, none, NO_STEERING)).toBe(
      "Pick at least one hypothesis, or stop the scan",
    );
    const added = [{ sliceId: "S1", attackFocus: "injection", reason: "SQL" }];
    expect(investigated(picks, none, { added })).toBe(1);
    expect(steeringProblem(picks, none, { ...NO_STEERING, added })).toBeNull();
  });

  it("leaves a view without picks to the table, with no exact flag", () => {
    expect(isPickList(triage)).toBe(false);
    expect(buildDecision(triage, startingChoices(triage))).not.toHaveProperty(
      "exact",
    );
  });
});

describe("steeringProblem", () => {
  it("asks for an attack focus and a reason before a redirect applies", () => {
    const empty = { sliceId: "", attackFocus: "", reason: "" };
    expect(
      steeringProblem(
        iteration,
        { H1: "redirect" },
        {
          ...NO_STEERING,
          redirect: empty,
        },
      ),
    ).toBe("Pick an attack focus and write a reason");
    expect(
      steeringProblem(
        iteration,
        { H1: "redirect" },
        {
          ...NO_STEERING,
          redirect: { ...empty, attackFocus: "injection", reason: "SQL" },
        },
      ),
    ).toBeNull();
    expect(
      steeringProblem(
        iteration,
        { H1: "continue" },
        {
          ...NO_STEERING,
          redirect: empty,
        },
      ),
    ).toBeNull();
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

  it("puts items with nothing to decide last", () => {
    const rows = answerRows(
      view("recon", [
        {
          id: "C1",
          type: "gap",
          summary: "route is in no slice",
          severity: "high",
        },
        { id: "S1", type: "slice", summary: "HTTP server" },
      ]),
    );
    expect(rows.map((r) => r.item.id)).toEqual(["S1", "C1"]);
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
});

describe("iterationItems", () => {
  it("parts the hypothesis to decide on from its findings and the queue", () => {
    const items = iterationItems(
      view(
        "iteration",
        [
          { id: "H1", type: "hypothesis", summary: "x" },
          { id: "F1", type: "finding", summary: "found" },
          { id: "H3", type: "hypothesis", summary: "y" },
        ],
        { hypothesis: "H1" },
      ),
    );
    expect(items.current?.id).toBe("H1");
    expect(items.found.map((i) => i.id)).toEqual(["F1"]);
    expect(items.next.map((i) => i.id)).toEqual(["H3"]);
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
