import { describe, expect, it } from "vitest";

import { type AiScan, AiScanStatus } from "./ai-scan.entity";
import { scanStep, stepDetail } from "./ai-scan-steps";

const scan = (
  stage: string | null,
  progress: AiScan["progress"] = null,
  status = AiScanStatus.RUNNING,
) => ({ status, stage, progress, started_on: "2026-12-01T09:01:00.000Z" });

describe("scanStep", () => {
  it.each([
    ["snapshot", 1],
    ["recon", 1],
    ["checkpoint:recon", 1],
    ["triage", 2],
    ["checkpoint:triage", 2],
    ["pass", 3],
    ["verify", 3],
    ["checkpoint:iteration", 3],
    ["merge", 4],
    ["citations", 4],
    ["checkpoint:findings", 4],
    ["finish", 4],
    [null, 1],
  ])("%s is step %i", (stage, step) => {
    expect(scanStep(scan(stage))).toBe(step);
  });

  it("is before the first step while queued to start", () => {
    const queued = { ...scan(null, null, AiScanStatus.QUEUED) };
    expect(scanStep({ ...queued, started_on: null })).toBe(0);
  });

  it.each([
    ["checkpoint:recon", 2],
    ["checkpoint:triage", 3],
    ["checkpoint:iteration", 3],
    ["checkpoint:findings", 4],
  ])("goes on from an answered %s to step %i", (before, step) => {
    const answered = scan("apply", { stage: before }, AiScanStatus.QUEUED);
    expect(scanStep(answered)).toBe(step);
    expect(stepDetail(answered)).toBe("Waiting for a free scan slot");
  });

  // An unattended scan answers itself, so its progress also says "apply".
  it.each([
    [{ hypothesesCap: 20, slicesDone: 0, slicesTotal: 9 }, 2],
    [{ hypothesesLeft: 3 }, 3],
    [{ hypothesesLeft: 0 }, 4],
  ])("reads the step from the counts %j", (counts, step) => {
    expect(scanStep(scan("apply", { stage: "apply", ...counts }))).toBe(step);
  });

  it("stays on the step a stop interrupted", () => {
    const stopping = scan("stop", { stage: "triage" });
    expect(scanStep(stopping)).toBe(2);
    expect(stepDetail(stopping)).toBe("Stopping");
  });
});

describe("stepDetail", () => {
  it("counts triage slices and names the hypothesis and pass", () => {
    expect(
      stepDetail(scan("triage", { slicesDone: 10, slicesTotal: 21 })),
    ).toBe("Slice 11 of 21");
    expect(
      stepDetail(
        scan("verify", {
          currentPass: 2,
          maxPasses: 12,
          hypothesis: { key: "H4", summary: "Search input reaches SQL" },
        }),
      ),
    ).toBe("H4, pass 2 of up to 12");
    expect(stepDetail(scan("recon"))).toBeNull();
  });
});
