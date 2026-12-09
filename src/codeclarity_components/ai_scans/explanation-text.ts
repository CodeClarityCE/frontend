/** A run of an explanation: plain words, code, or a file reference like "auth.ts:12-20". */
interface TextSpan {
  kind: "text" | "code" | "file";
  text: string;
}

/** A paragraph, or a list when the model wrote "(a) ... (b) ..." in a sentence. */
export interface TextBlock {
  kind: "paragraph" | "list";
  items: TextSpan[][];
}

// Short sentences share a paragraph up to about this many characters.
const PARAGRAPH = 180;
const FILE_TYPES = new Set(
  "c cc cjs cpp cs css cts go h html java js json jsx kt mjs mts php py rb rs scss sh sql toml ts tsx vue xml yaml yml".split(
    " ",
  ),
);
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|approx|no)\.$/i;
const MARKER = /^\((?:[a-h]|[1-9])\)\s/;

function sentences(text: string): string[] {
  const out: string[] = [];
  for (const part of text.trim().split(/(?<=[.!?])\s+(?=[^a-z\s])/)) {
    const last = out.at(-1);
    if (last !== undefined && ABBREVIATION.test(last)) {
      out[out.length - 1] = `${last} ${part}`;
    } else out.push(part);
  }
  return out;
}

const count = (text: string, char: string): number =>
  text.split(char).length - 1;

// Splits a word from the punctuation around it, keeping the brackets of a call like "list()".
function trimWord(word: string): [before: string, core: string, after: string] {
  let start = 0;
  let end = word.length;
  while (start < end && `(["'`.includes(word.charAt(start))) start++;
  while (end > start) {
    const core = word.slice(start, end);
    const c = core.charAt(core.length - 1);
    const closes = c === ")" && count(core, ")") > count(core, "(");
    if (!closes && !`],.;:"'`.includes(c)) break;
    end--;
  }
  return [word.slice(0, start), word.slice(start, end), word.slice(end)];
}

function kindOf(word: string): TextSpan["kind"] {
  const path = word.split(":", 1)[0]!;
  const dot = path.lastIndexOf(".");
  if (dot > 0 && FILE_TYPES.has(path.slice(dot + 1))) return "file";
  const code =
    /^[a-z]+[A-Z]/.test(word) ||
    /\w_\w/.test(word) ||
    /\w\(/.test(word) ||
    /^@\w/.test(word) ||
    /^\/[\w:]/.test(word);
  return code ? "code" : "text";
}

// A call with its arguments, like "find({ id: x })", with at most one call inside another.
// eslint-disable-next-line security/detect-unsafe-regex -- every repeat is bounded and the two branches never start alike
const CALL = /(`[^`]+`|@?[\w$.]{1,80}\((?:[^()`]|\([^()`]{0,100}\)){0,100}\))/;

function spans(text: string): TextSpan[] {
  const out: TextSpan[] = [];
  const push = (kind: TextSpan["kind"], part: string): void => {
    if (part === "") return;
    const last = out.at(-1);
    if (kind === "text" && last?.kind === "text") last.text += part;
    else out.push({ kind, text: part });
  };
  for (const quoted of text.split(CALL)) {
    if (quoted.length > 2 && quoted.startsWith("`") && quoted.endsWith("`")) {
      const code = quoted.slice(1, -1);
      push(kindOf(code) === "file" ? "file" : "code", code);
      continue;
    }
    if (CALL.test(quoted)) {
      push("code", quoted);
      continue;
    }
    for (const word of quoted.split(/(\s+)/)) {
      const [before, core, after] = trimWord(word);
      push("text", before);
      push(kindOf(core), core);
      push("text", after);
    }
  }
  return out;
}

/** Breaks a model's explanation, often one long run of text, into short paragraphs and lists. */
export function explanationBlocks(text: string): TextBlock[] {
  const out: TextBlock[] = [];
  let paragraph = "";
  const flush = (): void => {
    if (paragraph) out.push({ kind: "paragraph", items: [spans(paragraph)] });
    paragraph = "";
  };
  for (const given of text.split(/\n+/)) {
    const pieces = sentences(given).flatMap((s) =>
      s.split(/\s+(?=\((?:[a-h]|[1-9])\)\s)/),
    );
    // One marker alone is not a list.
    const listed = pieces.filter((p) => MARKER.test(p)).length > 1;
    for (const piece of pieces) {
      if (listed && MARKER.test(piece)) {
        flush();
        const item = spans(piece.replace(MARKER, "").replace(/[;,]$/, ""));
        const last = out.at(-1);
        if (last?.kind === "list") last.items.push(item);
        else out.push({ kind: "list", items: [item] });
        continue;
      }
      if (paragraph && paragraph.length + piece.length > PARAGRAPH) flush();
      paragraph += paragraph ? ` ${piece}` : piece;
    }
    flush();
  }
  return out;
}
