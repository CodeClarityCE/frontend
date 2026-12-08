import { describe, expect, it } from "vitest";

import { keyCitation } from "./finding-display";

const quote = (
  file: string,
  start: number,
  end: number,
  flag: string | null = null,
): Parameters<typeof keyCitation>[0]["citations"][number] => ({
  file,
  start_line: start,
  end_line: end,
  lines: [],
  flag,
});

describe("keyCitation", () => {
  const at = (citations: ReturnType<typeof quote>[]): number | undefined =>
    keyCitation({ file: "a.ts", line: 155, citations })?.start_line;

  it("takes the quote at the finding's line, or the next one in its file", () => {
    expect(
      at([
        quote("b.ts", 84, 93),
        quote("a.ts", 188, 189),
        quote("a.ts", 150, 160),
      ]),
    ).toBe(150);
    expect(
      at([
        quote("b.ts", 84, 93),
        quote("a.ts", 188, 189),
        quote("a.ts", 161, 171),
      ]),
    ).toBe(161);
  });

  it("falls back to the first quote and never takes one that did not match", () => {
    expect(at([quote("a.ts", 155, 156, "gone"), quote("b.ts", 84, 93)])).toBe(
      84,
    );
    expect(at([quote("a.ts", 155, 156, "gone")])).toBeUndefined();
  });
});
