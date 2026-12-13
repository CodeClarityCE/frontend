import { describe, expect, it } from "vitest";

import { BusinessLogicError } from "@/utils/api/BaseRepository";

import { activeScansOf, queuePlace } from "./ai-scan-queue";

describe("queuePlace", () => {
  it("says the place with its English ordinal", () => {
    expect(
      [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(queuePlace),
    ).toEqual([
      "Next in queue",
      "2nd in queue",
      "3rd in queue",
      "4th in queue",
      "11th in queue",
      "12th in queue",
      "13th in queue",
      "21st in queue",
      "22nd in queue",
      "23rd in queue",
      "101st in queue",
      "111th in queue",
    ]);
  });
});

describe("activeScansOf", () => {
  it("reads the active scans a refused start names", () => {
    const scan = {
      id: "scan-9",
      status: "running",
      project_id: "proj-2",
      project_name: "web",
      created_on: "2026-12-02T08:00:00.000Z",
    };
    const err = new BusinessLogicError("AiScanProjectBusy", "busy", {
      active_scans: [scan],
    });
    expect(activeScansOf(err)).toEqual([scan]);
  });

  it("is empty for other errors", () => {
    expect(activeScansOf(new BusinessLogicError("Other", "no"))).toEqual([]);
    expect(activeScansOf(new Error("x"))).toEqual([]);
  });
});
