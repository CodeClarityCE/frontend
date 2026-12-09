import { describe, expect, it } from "vitest";

import { FindingReviewState, type FindingRow } from "./ai-scan.entity";
import {
  findingGroups,
  findingsSummary,
  listedKeys,
  nextToReview,
  verdictReason,
} from "./finding-groups";

const item = (id: string, verdict: string | null, severity = "medium") => ({
  id,
  verdict,
  severity,
});

describe("findingGroups", () => {
  it("groups by verdict, most severe first", () => {
    const groups = findingGroups([
      item("F1", "refuted"),
      item("F2", "confirmed", "low"),
      item("F3", "accepted", "high"),
      item("F4", "not verified"),
      item("F5", null),
    ]);
    expect(groups.confirmed.map((i) => i.id)).toEqual(["F3", "F2"]);
    expect(groups.refuted.map((i) => i.id)).toEqual(["F1"]);
    expect(groups.unverified.map((i) => i.id)).toEqual(["F4", "F5"]);
  });
});

describe("findingsSummary", () => {
  it.each([
    [
      ["confirmed", "accepted", "refuted"],
      "3 findings: 2 confirmed by the verifier, 1 refuted",
    ],
    [["refuted"], "1 finding: 1 refuted by the verifier"],
    [
      ["confirmed", null],
      "2 findings: 1 confirmed by the verifier, 1 not verified",
    ],
  ])("sums up %j", (verdicts, text) => {
    expect(findingsSummary(verdicts.map((v, i) => item(`F${i + 1}`, v)))).toBe(
      text,
    );
  });
});

describe("verdictReason", () => {
  it.each([
    ["Refuted: only an admin can set it.", "only an admin can set it."],
    ["confirmed: q reaches the SQL", "q reaches the SQL"],
    ["Confirmed by reading the route", "Confirmed by reading the route"],
    ["", ""],
  ])("reads %j as %j", (summary, reason) => {
    expect(verdictReason(summary)).toBe(reason);
  });
});

describe("links between findings", () => {
  const row = (
    key: string,
    verdict: string,
    review: FindingReviewState,
    also: string[] = [],
  ): FindingRow =>
    ({ key, verdict, review_state: review, also }) as unknown as FindingRow;
  const { CONFIRMED, UNREVIEWED } = FindingReviewState;
  const rows = [
    row("F1", "refuted", UNREVIEWED),
    row("F2", "accepted", UNREVIEWED),
    row("F3", "accepted", CONFIRMED, ["F4", "F5"]),
  ];

  it("goes to the next unreviewed finding in list order, then starts over", () => {
    expect(nextToReview(rows, "F2")?.key).toBe("F1");
    expect(nextToReview(rows, "F1")?.key).toBe("F2");
    expect(nextToReview(rows.slice(1), "F2")).toBeNull();
  });

  it("names each similar finding once, by its listed key", () => {
    expect(listedKeys(["F3", "F4", "F5", "F9"], rows, "F2")).toEqual([
      "F3",
      "F9",
    ]);
    expect(listedKeys(["F4"], rows, "F3")).toEqual([]);
  });
});
