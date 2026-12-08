import { describe, expect, it } from "vitest";

import {
  findingGroups,
  findingsSummary,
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
