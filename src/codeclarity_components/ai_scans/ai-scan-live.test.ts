import { describe, expect, it } from "vitest";

import {
  type AiScanCheckpoint,
  AiScanCheckpointStatus,
  type AiScanHypothesis,
  AiScanMode,
  AiScanStatus,
  type CheckpointKind,
} from "./ai-scan.entity";
import {
  costText,
  currentStep,
  endedText,
  hypothesisQueue,
  modelActivity,
  progressLine,
  timelineEntry,
  tokensText,
  triageProgress,
} from "./ai-scan-live";

describe("hypothesisQueue", () => {
  it("lists the one being investigated, those to come in queue order and those done", () => {
    const h = (key: string, status: string, queue: number | null = null) =>
      ({ key, status, queue }) as AiScanHypothesis;
    const queue = hypothesisQueue([
      h("H1", "picked", 2),
      h("H2", "not-picked"),
      h("H3", "stopped"),
      h("H4", "iterating"),
      h("H9", "picked", 1),
    ]);
    expect(queue.now.map((x) => x.key)).toEqual(["H4"]);
    expect(queue.next.map((x) => x.key)).toEqual(["H9", "H1"]);
    expect(queue.done.map((x) => x.key)).toEqual(["H3"]);
  });
});

describe("endedText", () => {
  const mo = { id: "u1", name: "Mo Derator" };
  it.each([
    [6, "nothing-new", null, "6 passes, nothing new came up"],
    [0, "user-skipped", mo, "Skipped by Mo Derator"],
    [1, "user-skipped", mo, "Skipped by Mo Derator after 1 pass"],
    [2, "user-skipped", null, "Skipped after 2 passes"],
    [3, null, null, "3 passes"],
  ])("%i passes ended by %s", (passes, stop, skipped_by, text) => {
    expect(endedText({ passes, stop, skipped_by })).toBe(text);
  });
});

describe("currentStep", () => {
  it("names the iteration pass and the hypothesis it is on", () => {
    expect(
      currentStep({
        status: AiScanStatus.RUNNING,
        stage: "pass",
        progress: {
          currentPass: 2,
          maxPasses: 3,
          hypothesis: { key: "H4", summary: "Search input reaches SQL" },
        },
      }),
    ).toBe("Investigation: pass 2/3 on H4: Search input reaches SQL");
  });

  it("counts the slice triage is on", () => {
    const scan = {
      status: AiScanStatus.RUNNING,
      stage: "triage",
      progress: {
        slicesDone: 10,
        slicesTotal: 21,
        slice: { key: "S11", title: "Organizations" },
      },
    };
    expect(currentStep(scan)).toBe("Triage: slice 11 of 21");
    expect(triageProgress(scan)).toEqual({
      done: 10,
      current: 11,
      total: 21,
      slice: { key: "S11", title: "Organizations" },
    });
    expect(triageProgress({ ...scan, stage: "merge" })).toBeNull();
  });

  it("names the checkpoint a scan waits at", () => {
    expect(
      currentStep({
        status: AiScanStatus.WAITING_FOR_USER,
        stage: "checkpoint:triage",
        progress: null,
      }),
    ).toBe("Waiting for an answer at the triage checkpoint");
  });

  it("says plainly what the other steps do", () => {
    const step = (stage: string): string | null =>
      currentStep({ status: AiScanStatus.RUNNING, stage, progress: null });
    expect(step("recon")).toBe("Recon: splitting the project into slices");
    expect(step("verify")).toBe("Investigation: verifying findings");
    expect(step("pass")).toBe("Investigation");
    expect(step("something-new")).toBe("something-new");
  });

  it("has no step once the scan ended, and a queued scan waits for a slot", () => {
    expect(
      currentStep({
        status: AiScanStatus.FINISHED,
        stage: "finish",
        progress: null,
      }),
    ).toBeNull();
    expect(
      currentStep({
        status: AiScanStatus.QUEUED,
        stage: null,
        progress: null,
        started_on: null,
      }),
    ).toBe("Queued for a free scan slot");
  });

  it("says an answered scan waits for a free slot to go on", () => {
    expect(
      currentStep({
        status: AiScanStatus.QUEUED,
        stage: "apply",
        progress: null,
        started_on: "2026-12-01T09:00:00.000Z",
      }),
    ).toBe("Answer saved, waiting for a free scan slot to go on");
  });
});

describe("progressLine", () => {
  const scan = {
    status: AiScanStatus.RUNNING,
    started_on: "2026-12-01T09:00:00.000Z",
    ended_on: null,
    progress: {
      elapsedMs: 60_000,
      driverMs: 4 * 60_000 + 20_000,
      hypothesesLeft: 3,
      currentPass: 2,
      maxPasses: 3,
      estimateMs: 35 * 60_000,
    },
  };

  it("counts elapsed time up to now while the scan runs", () => {
    expect(progressLine(scan, new Date("2026-12-01T10:12:30.000Z"))).toEqual([
      "Elapsed 1 h 12 min",
      "Waiting for you 4 min",
      "3 hypotheses left",
      "Pass 2 of 3",
      "About 35 min left",
    ]);
  });

  it("keeps the stored elapsed time once the scan ended, with no estimate", () => {
    expect(
      progressLine(
        {
          ...scan,
          status: AiScanStatus.FINISHED,
          ended_on: "2026-12-01T09:00:45.000Z",
          progress: {
            elapsedMs: 45_000,
            driverMs: 0,
            hypothesesLeft: 1,
            estimateMs: 1,
          },
        },
        new Date("2026-12-02T00:00:00.000Z"),
      ),
    ).toEqual(["Elapsed 45 s", "1 hypothesis left"]);
  });

  it("is empty before the scan started", () => {
    expect(
      progressLine(
        {
          status: AiScanStatus.QUEUED,
          started_on: null,
          ended_on: null,
          progress: null,
        },
        new Date(),
      ),
    ).toEqual([]);
  });

  it("ends with the running cost against the cap on a hosted endpoint", () => {
    const parts = progressLine(
      { ...scan, cost_usd: 3.4567, cost_cap_usd: 25 },
      new Date("2026-12-01T10:12:30.000Z"),
    );
    expect(parts.at(-1)).toBe("Cost $3.46 of $25.00");
  });

  it("adds the current wait to the time spent waiting for people", () => {
    const parts = progressLine(
      {
        ...scan,
        status: AiScanStatus.WAITING_FOR_USER,
        waiting_since: "2026-12-01T10:00:00.000Z",
        progress: { driverMs: 5 * 60_000 },
      },
      new Date("2026-12-01T10:12:00.000Z"),
    );
    expect(parts).toContain("Waiting for you 17 min");
  });

  it("says how many hypotheses may be investigated before triage picked", () => {
    const parts = progressLine(
      { ...scan, progress: { hypothesesCap: 10, hypothesesFound: 39 } },
      new Date("2026-12-01T10:12:00.000Z"),
    );
    expect(parts).toContain("Up to 10 hypotheses will be investigated");
    expect(parts.join(" ")).not.toContain("hypotheses left");
  });

  it("leaves the tokens to the Details tab", () => {
    const parts = progressLine(
      { ...scan, progress: { inputTokens: 12345, outputTokens: 678 } },
      new Date("2026-12-01T10:12:30.000Z"),
    );
    expect(parts.join(" ")).not.toContain("12,345");
  });
});

describe("modelActivity", () => {
  const now = new Date("2026-12-01T10:10:00.000Z");
  const scan = {
    status: AiScanStatus.RUNNING,
    mode: AiScanMode.COMPANION,
    progress: { lastResponseAt: "2026-12-01T10:09:48.000Z" },
  };
  const answeredAt = (on: string) => [{ answered_on: on }];

  it("says how long ago the model answered", () => {
    expect(
      modelActivity(scan, answeredAt("2026-12-01T09:00:00.000Z"), now),
    ).toBe("Last model response 12 s ago");
  });

  it("counts silence from a newer checkpoint answer, not from before the wait", () => {
    const stalled = answeredAt("2026-12-01T10:00:00.000Z");
    const before = {
      ...scan,
      progress: { lastResponseAt: "2026-12-01T08:00:00.000Z" },
    };
    expect(modelActivity(before, stalled, now)).toBe(
      "No model response since the last answer, 10 min ago",
    );
    // An unattended scan answers itself, so nobody is waited for.
    expect(
      modelActivity({ ...before, mode: AiScanMode.UNATTENDED }, stalled, now),
    ).toBe("Last model response 2 h 10 min ago");
  });

  it("says when the model has not answered yet, and nothing unless running", () => {
    expect(modelActivity({ ...scan, progress: null }, [], now)).toBe(
      "No model response yet",
    );
    expect(
      modelActivity(
        { ...scan, status: AiScanStatus.WAITING_FOR_USER },
        [],
        now,
      ),
    ).toBeNull();
  });
});

describe("tokensText", () => {
  const progress = { inputTokens: 12345, outputTokens: 678 };

  it("shows the tokens of an Ollama scan only", () => {
    expect(tokensText({ progress, cost_cap_usd: null })).toBe(
      "12,345 in, 678 out",
    );
    expect(tokensText({ progress, cost_usd: 1, cost_cap_usd: 25 })).toBeNull();
    expect(tokensText({ progress: null })).toBeNull();
  });
});

describe("costText", () => {
  it("is null on an Ollama endpoint", () => {
    expect(costText({ cost_usd: null, cost_cap_usd: null })).toBeNull();
  });

  it("shows cents under a dollar", () => {
    expect(costText({ cost_usd: 0.004, cost_cap_usd: 10 })).toBe(
      "$0.00 of $10.00",
    );
  });
});

function checkpoint(
  overrides: Partial<AiScanCheckpoint> = {},
): AiScanCheckpoint {
  return {
    id: "cp-2",
    seq: 2,
    kind: "triage",
    status: AiScanCheckpointStatus.ANSWERED,
    view: {
      seq: 2,
      kind: "triage",
      items: [
        {
          id: "H1",
          type: "hypothesis",
          summary: "Admin route skips the role check",
        },
        { id: "H2", type: "hypothesis", summary: "Login has no rate limit" },
      ],
      slices: [{ id: "S1", title: "HTTP server" }],
      catalog: ["xss"],
      progress: {},
    },
    decision: {
      kind: "triage",
      accept: ["H1"],
      reject: ["H2"],
      add: [
        {
          sliceId: "S1",
          attackFocus: "xss",
          reason: "The admin page echoes the name",
        },
      ],
      guidance: [
        { target: { kind: "hypothesis", id: "H1" }, text: "Check jobs too" },
      ],
      marks: { H1: "suggested", H2: "typed" },
    },
    answered_by: { id: "u1", name: "Mo Derator" },
    answered_on: "2026-12-01T09:30:00.000Z",
    created_on: "2026-12-01T09:20:00.000Z",
    ...overrides,
  };
}

describe("timelineEntry", () => {
  it("lists a companion checkpoint's decisions with their marks and who decided, free text typed", () => {
    expect(timelineEntry(checkpoint(), AiScanMode.COMPANION)).toEqual({
      title: "Triage checkpoint",
      decider: "Mo Derator",
      counts: "1 accepted, 1 rejected, 1 added, 1 note",
      decisions: [
        {
          id: "H1",
          summary: "Admin route skips the role check",
          text: "Accepted",
          mark: "suggested",
        },
        {
          id: "H2",
          summary: "Login has no rate limit",
          text: "Rejected",
          mark: "typed",
        },
        {
          id: null,
          summary: null,
          text: "Added a hypothesis: xss in HTTP server (The admin page echoes the name)",
          mark: "typed",
        },
        {
          id: "H1",
          summary: "Admin route skips the role check",
          text: "Note: Check jobs too",
          mark: "typed",
        },
      ],
    });
  });

  it("shows an unattended scan's pass decisions as decided by the scan", () => {
    const entry = timelineEntry(
      checkpoint({
        kind: "iteration",
        view: {
          ...checkpoint().view,
          kind: "iteration",
          hypothesis: "H1",
          pass: 2,
          passMax: 12,
        },
        decision: { kind: "iteration", action: "continue" },
        answered_by: null,
      }),
      AiScanMode.UNATTENDED,
    );
    expect(entry).toEqual({
      title: "Iteration checkpoint, pass 2/12",
      decider: "The scan (unattended)",
      counts: null,
      decisions: [
        {
          id: "H1",
          summary: "Admin route skips the role check",
          text: "Investigate",
          mark: null,
        },
      ],
    });
    expect(
      timelineEntry(
        checkpoint({ decision: { kind: "triage" }, answered_by: null }),
        AiScanMode.UNATTENDED,
      ).decisions,
    ).toEqual([
      {
        id: null,
        summary: null,
        text: "Went on with the suggested picks",
        mark: null,
      },
    ]);
  });

  it("names a skipped rest, removed slices and reviewed findings", () => {
    const text = (
      kind: CheckpointKind,
      decision: Record<string, unknown>,
    ): string[] =>
      timelineEntry(
        checkpoint({
          kind,
          view: { ...checkpoint().view, kind, hypothesis: "H1" },
          decision: { kind, ...decision },
        }),
        AiScanMode.COMPANION,
      ).decisions.map((d) => d.text);
    expect(text("iteration", { action: "stop-all" })).toEqual([
      "Skip all that are left",
    ]);
    expect(text("recon", { remove: ["S1"] })).toEqual(["Removed"]);
    expect(text("recon", {})).toEqual(["Kept every slice"]);
    expect(text("findings", { accepted: ["H1"], rejected: ["H2"] })).toEqual([
      "Accepted as Confirmed",
      "Rejected as False positive",
    ]);
  });

  it("sums up an iteration answered with a note, and leaves out its only pass", () => {
    const entry = timelineEntry(
      checkpoint({
        kind: "iteration",
        view: {
          ...checkpoint().view,
          kind: "iteration",
          hypothesis: "H1",
          pass: 1,
          passMax: 12,
        },
        decision: {
          kind: "iteration",
          action: "stop",
          guidance: [
            { target: { kind: "hypothesis", id: "H2" }, text: "Check jobs" },
          ],
        },
      }),
      AiScanMode.COMPANION,
    );
    expect(entry.title).toBe("Iteration checkpoint");
    expect(entry.counts).toBe("H1: Skip, 1 note");
  });

  it("says when nobody answered yet or the person left", () => {
    expect(
      timelineEntry(
        checkpoint({
          status: AiScanCheckpointStatus.WAITING,
          decision: null,
          answered_by: null,
          answered_on: null,
        }),
        AiScanMode.COMPANION,
      ),
    ).toMatchObject({ decider: "Not answered", decisions: [] });
    expect(
      timelineEntry(checkpoint({ answered_by: null }), AiScanMode.COMPANION)
        .decider,
    ).toBe("A former member");
  });
});
