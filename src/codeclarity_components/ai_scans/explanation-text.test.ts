import { describe, expect, it } from "vitest";

import { explanationBlocks, type TextBlock } from "./explanation-text";

const plain = (b: TextBlock): string[] =>
  b.items.map((spans) => spans.map((s) => s.text).join(""));
const marked = (text: string): string[] =>
  explanationBlocks(text)
    .flatMap((b) => b.items.flat())
    .filter((s) => s.kind !== "text")
    .map((s) => `${s.kind} ${s.text}`);

describe("explanationBlocks", () => {
  it("breaks a long run of sentences into paragraphs and keeps every word", () => {
    const long = "The handler trusts the id in the URL and never checks it. ";
    const text = long.repeat(8).trim();
    const blocks = explanationBlocks(text);
    expect(blocks.length).toBeGreaterThan(1);
    expect(blocks.flatMap(plain).join(" ")).toBe(text);
  });

  it("does not break after an abbreviation or inside a file name", () => {
    const text = `${"x".repeat(170)} e.g. Admin routes in auth.controller.ts:12 stay open.`;
    expect(explanationBlocks(text)).toHaveLength(1);
  });

  it("turns lettered points into a list, but not a single one", () => {
    const blocks = explanationBlocks(
      "It has gaps: (a) no IPv6 range; (b) the answer is dropped. Impact is capped.",
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      "paragraph",
      "list",
      "paragraph",
    ]);
    expect(plain(blocks[1]!)).toEqual([
      "no IPv6 range",
      "the answer is dropped.",
    ]);
    expect(explanationBlocks("Only (a) is open here.")).toHaveLength(1);
  });

  it("sets code and file references apart, without the punctuation around them", () => {
    expect(
      marked(
        "POST /org/:org_id/add (gitlab.controller.ts:77-91) calls list(), then `save it` with @IsArray.",
      ),
    ).toEqual([
      "code /org/:org_id/add",
      "file gitlab.controller.ts:77-91",
      "code list()",
      "code save it",
      "code @IsArray",
    ]);
  });

  it("leaves product names and plain words alone", () => {
    expect(
      marked("GitLab and ClickUp read/write over OAuth, e.g. 1.5 MB."),
    ).toEqual([]);
  });

  it("keeps the model's own line breaks", () => {
    expect(explanationBlocks("First.\n\nSecond.")).toHaveLength(2);
  });

  it("keeps a call and its arguments together, but not prose in brackets", () => {
    const [block] = explanationBlocks(
      "It calls findOneBy({ id: analyzerId }) and (later) has(role, of(user)) in the service (get, list).",
    );
    expect(
      block!.items[0]!.filter((s) => s.kind === "code").map((s) => s.text),
    ).toEqual(["findOneBy({ id: analyzerId })", "has(role, of(user))"]);
  });
});
