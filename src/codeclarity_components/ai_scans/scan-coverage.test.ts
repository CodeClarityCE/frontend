import { describe, expect, it } from "vitest";

import type { AiScanHypothesis } from "./ai-scan.entity";
import { coverageText } from "./scan-coverage";

const some = (
  count: number,
  status: string,
  stop: string | null = null,
): AiScanHypothesis[] =>
  Array.from({ length: count }, () => ({ status, stop }) as AiScanHypothesis);

describe("coverageText", () => {
  it("counts what was investigated and what was not", () => {
    expect(
      coverageText([
        ...some(6, "stopped", "nothing-new"),
        ...some(4, "stopped", "user-skipped"),
        ...some(33, "not-picked"),
        ...some(47, "rejected"),
      ]),
    ).toBe(
      "6 of 90 suspected flaws were investigated (4 skipped, 33 not picked, 47 rejected).",
    );
  });

  it("names those a stopped scan never reached", () => {
    expect(coverageText([...some(1, "iterating"), ...some(2, "picked")])).toBe(
      "1 of 3 suspected flaws were investigated (2 not reached).",
    );
  });

  it("says nothing without suspected flaws, and no more than needed", () => {
    expect(coverageText([])).toBeNull();
    expect(coverageText(some(1, "stopped"))).toBe(
      "1 of 1 suspected flaw was investigated.",
    );
  });
});
