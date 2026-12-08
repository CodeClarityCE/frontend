import type {
  AiScanCheckpoint,
  CheckpointDecision,
  CheckpointKind,
  CheckpointMark,
  FindingDetail,
} from "./ai-scan.entity";

type View = AiScanCheckpoint["view"];
type Item = View["items"][number];

/** What a person picked for each item they can decide on, by item id. */
export type Choices = Record<string, string>;

// The choice that changes nothing, per item type.
const UNCHANGED: Record<string, string> = {
  slice: "keep",
  hypothesis: "none",
  finding: "none",
};

// The choice that changes nothing; an iteration goes on.
function unchanged(view: View, item: Item): string {
  if (view.kind === "iteration") return "continue";
  return UNCHANGED[item.type] ?? "none";
}

// The value a row starts with: the suggestion, else the choice that changes nothing.
function suggested(view: View, item: Item): string {
  return item.suggestion?.action ?? unchanged(view, item);
}

// The item type a person decides on at each checkpoint kind; coverage gaps are shown only.
const DECIDES: Record<CheckpointKind, string> = {
  recon: "slice",
  triage: "hypothesis",
  iteration: "hypothesis",
  findings: "finding",
};

/** True when a person decides on this item; an iteration checkpoint asks only about its hypothesis. */
function isDecidable(view: View, item: Item): boolean {
  if (view.kind === "iteration") return item.id === view.hypothesis;
  return item.type === DECIDES[view.kind];
}

function decidable(view: View): Item[] {
  return view.items.filter((i) => isDecidable(view, i));
}

/** Each decidable item's starting choice. */
export function startingChoices(view: View): Choices {
  return Object.fromEntries(
    decidable(view).map((i) => [i.id, suggested(view, i)]),
  );
}

/** A hypothesis typed into the add form. */
export interface HypothesisInput {
  sliceId: string;
  attackFocus: string;
  reason: string;
}

/** Free text a person adds: hypotheses (triage) and notes by item id. */
export interface Steering {
  added: HypothesisInput[];
  notes: Record<string, string>;
}

export const NO_STEERING: Steering = { added: [], notes: {} };

// Items a guidance note may target; the service refuses notes on coverage gaps.
export const takesNote = (item: Item): boolean => item.type !== "gap";

function guidanceOf(
  view: View,
  notes: Record<string, string>,
): CheckpointDecision["guidance"] {
  const out = view.items
    .filter((i) => takesNote(i) && (notes[i.id] ?? "").trim() !== "")
    .map((i) => ({
      target: { kind: i.type, id: i.id },
      text: notes[i.id]!.trim(),
    }));
  return out.length > 0 ? out : undefined;
}

/** True for a triage view that names its picks; one stored by an older service does not. */
export function isPickList(view: View): boolean {
  return (
    view.kind === "triage" &&
    view.items.some((i) => i.suggestion?.action === "accept")
  );
}

/** How many hypotheses a pick list sends to investigation, added ones included. */
export function investigated(
  view: View,
  choices: Choices,
  steering: Pick<Steering, "added">,
): number {
  return pickGroups(view, choices).investigate.length + steering.added.length;
}

/** The choice that leaves a hypothesis out: a rejection only where the scan had an opinion. */
export const leftOut = (item: Item): string =>
  item.suggestion ? "reject" : "none";

/** A pick list's three groups as the choices stand, most severe first. */
export function pickGroups(
  view: View,
  choices: Choices,
): Record<"investigate" | "open" | "skip", Item[]> {
  const groups: ReturnType<typeof pickGroups> = {
    investigate: [],
    open: [],
    skip: [],
  };
  for (const item of [...view.items].sort(bySeverity)) {
    const choice = choices[item.id] ?? suggested(view, item);
    if (choice === "accept") groups.investigate.push(item);
    else if (item.suggestion?.action === "reject") groups.skip.push(item);
    else groups.open.push(item);
  }
  return groups;
}

/** Why Apply cannot send the decision yet, or null when it can. */
export function steeringProblem(
  view: View,
  choices: Choices,
  steering: Steering,
): string | null {
  if (isPickList(view)) {
    return investigated(view, choices, steering) === 0
      ? "Pick at least one hypothesis, or stop the scan"
      : null;
  }
  return null;
}

// An item's mark: suggested only when it kept its suggestion; none for an untouched row
// without one, except the iterated hypothesis, whose action is always sent.
function markOf(view: View, item: Item, chosen: string): CheckpointMark | null {
  if (item.suggestion) {
    return chosen === item.suggestion.action ? "suggested" : "typed";
  }
  const untouched = chosen === unchanged(view, item);
  return untouched && view.kind !== "iteration" ? null : "typed";
}

// A mark per decided item, and "typed" on everything a person wrote (add:<i>, guidance:<i>).
function marksOf(
  view: View,
  items: Item[],
  choice: (i: Item) => string,
  d: CheckpointDecision,
): Record<string, CheckpointMark> {
  const marks: Record<string, CheckpointMark> = {};
  for (const i of items) {
    const m = markOf(view, i, choice(i));
    if (m) marks[i.id] = m;
  }
  (d.add ?? []).forEach((_, n) => (marks[`add:${n}`] = "typed"));
  (d.guidance ?? []).forEach((_, n) => (marks[`guidance:${n}`] = "typed"));
  return marks;
}

/** The decision to post: the kind's fields from the choices and free text, with a mark per item. */
export function buildDecision(
  view: View,
  choices: Choices,
  steering: Steering = NO_STEERING,
): CheckpointDecision {
  const items = decidable(view);
  const choice = (i: Item): string => choices[i.id] ?? suggested(view, i);
  const picked = (action: string): Item[] =>
    items.filter((i) => choice(i) === action);
  const ids = (list: Item[]): string[] | undefined =>
    list.length > 0 ? list.map((i) => i.id) : undefined;

  const d: CheckpointDecision = { kind: view.kind, marks: {} };
  if (view.kind === "recon") {
    d.remove = ids(picked("remove"));
  } else if (view.kind === "triage") {
    d.accept = ids(picked("accept"));
    d.reject = ids(picked("reject"));
    if (isPickList(view)) d.exact = true;
    if (steering.added.length > 0) {
      d.add = steering.added.map((a) => ({
        sliceId: a.sliceId,
        attackFocus: a.attackFocus,
        reason: a.reason.trim(),
      }));
    }
  } else if (view.kind === "iteration") {
    const current = items[0];
    if (current) d.action = choice(current);
  } else if (view.kind === "findings") {
    d.accepted = ids(picked("accept"));
    d.rejected = ids(picked("reject"));
  }
  d.guidance = guidanceOf(view, steering.notes);
  d.marks = marksOf(view, items, choice, d);
  // Leaves out the fields nothing was picked for.
  for (const key of Object.keys(d) as (keyof CheckpointDecision)[]) {
    if (d[key] === undefined) delete d[key];
  }
  return d;
}

interface AnswerOption {
  value: string;
  label: string;
}

/** One table row: an item, the actions offered on it, its suggestion's rule and folded duplicates. */
export interface AnswerRow {
  item: Item;
  options: AnswerOption[];
  caption: string | null;
  duplicates: AnswerRow[];
}

const OPTIONS: Record<string, AnswerOption[]> = {
  slice: [
    { value: "keep", label: "Keep" },
    { value: "remove", label: "Remove" },
  ],
  hypothesis: [
    { value: "none", label: "Let the scan pick" },
    { value: "accept", label: "Accept: iterate" },
    { value: "reject", label: "Reject" },
  ],
};

/** What a person can say about a finding; "none" leaves it unreviewed for later. */
export const FINDING_OPTIONS: AnswerOption[] = [
  { value: "accept", label: "Confirmed" },
  { value: "reject", label: "False positive" },
  { value: "none", label: "Decide later" },
];

/** A findings checkpoint's items by the verifier's verdict, most severe first. */
export function findingGroups(
  view: Pick<View, "items">,
): Record<"confirmed" | "refuted" | "unverified", Item[]> {
  const groups: ReturnType<typeof findingGroups> = {
    confirmed: [],
    refuted: [],
    unverified: [],
  };
  for (const item of [...view.items].sort(bySeverity)) {
    if (item.verdict === "confirmed") groups.confirmed.push(item);
    else if (item.verdict === "refuted") groups.refuted.push(item);
    else groups.unverified.push(item);
  }
  return groups;
}

/** The result in a line, like "5 findings: 3 confirmed by the verifier, 2 refuted". */
export function findingsSummary(view: Pick<View, "items">): string {
  const { confirmed, refuted, unverified } = findingGroups(view);
  const n = view.items.length;
  const parts = [
    confirmed.length > 0 && `${confirmed.length} confirmed by the verifier`,
    refuted.length > 0 &&
      `${refuted.length} refuted${confirmed.length > 0 ? "" : " by the verifier"}`,
    unverified.length > 0 && `${unverified.length} not verified`,
  ].filter(Boolean);
  return `${n} ${n === 1 ? "finding" : "findings"}: ${parts.join(", ")}`;
}

/** What a person can decide about the next hypothesis. */
export const ITERATION_OPTIONS: AnswerOption[] = [
  { value: "continue", label: "Investigate it" },
  { value: "stop", label: "Skip it" },
  { value: "stop-all", label: "Skip it and everything after it" },
];

/** An iteration checkpoint's items: the hypothesis to decide on, its findings and the queue. */
export function iterationItems(view: View): {
  current: Item | null;
  found: Item[];
  next: Item[];
} {
  const rest = view.items.filter((i) => i.id !== view.hypothesis);
  return {
    current: view.items.find((i) => i.id === view.hypothesis) ?? null,
    found: rest.filter((i) => i.type === "finding"),
    next: rest.filter((i) => i.type === "hypothesis"),
  };
}

/** A slice's title, or nothing when the view does not name it. */
export const sliceTitleOf = (
  view: Pick<View, "slices">,
  id: string | undefined,
): string => (view.slices ?? []).find((s) => s.id === id)?.title ?? "";

const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};
const CONFIDENCE_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

const rank = (table: Record<string, number>, value?: string): number =>
  table[value?.toLowerCase() ?? ""] ?? 9;

// By severity, then by confidence; ties keep the view's order.
function bySeverity(a: Item, b: Item): number {
  return (
    rank(SEVERITY_RANK, a.severity) - rank(SEVERITY_RANK, b.severity) ||
    rank(CONFIDENCE_RANK, a.confidence) - rank(CONFIDENCE_RANK, b.confidence)
  );
}

// Suggestions first, then by severity and confidence.
function byAttention(a: Item, b: Item): number {
  return Number(!a.suggestion) - Number(!b.suggestion) || bySeverity(a, b);
}

// The item a rule match ("= H4") makes this one a duplicate of, when it is on screen.
function originalOf(item: Item, shown: Set<string>): string | null {
  for (const o of item.overlap ?? []) {
    const id = o.startsWith("= ") ? o.slice(2) : null;
    if (id && id !== item.id && shown.has(id)) return id;
  }
  return null;
}

/** The checkpoint's rows, those to decide on first, with rule duplicates folded under their original. */
export function answerRows(view: View): AnswerRow[] {
  const toRow = (item: Item): AnswerRow => {
    const options = isDecidable(view, item) ? (OPTIONS[item.type] ?? []) : [];
    return {
      item,
      options,
      caption: options.length > 0 ? (item.suggestion?.rule ?? null) : null,
      duplicates: [],
    };
  };
  const sorted = [...view.items].sort(
    (a, b) =>
      Number(!isDecidable(view, a)) - Number(!isDecidable(view, b)) ||
      byAttention(a, b),
  );
  const shown = new Set(view.items.map((i) => i.id));
  const originals = new Map<string, string>();
  for (const item of sorted) {
    const original = originalOf(item, shown);
    // A duplicate of a duplicate stays a row of its own.
    if (
      original &&
      !originalOf(
        view.items.find((i) => i.id === original)!,
        shown,
      )
    ) {
      originals.set(item.id, original);
    }
  }
  const rows = new Map<string, AnswerRow>();
  for (const item of sorted) {
    if (!originals.has(item.id)) rows.set(item.id, toRow(item));
  }
  for (const item of sorted) {
    const original = originals.get(item.id);
    if (original) rows.get(original)!.duplicates.push(toRow(item));
  }
  return [...rows.values()];
}

/** What the `why` sheet shows, in the finding page's shapes. */
export interface WhyEvidence {
  explanation: string | null;
  // The verifier's reason, without the verdict word it starts with.
  verdict: string | null;
  // How many citations the check could not match.
  flagged: number;
  description: string | null;
  entryPoints: string[];
  sourceToSink: FindingDetail["source_to_sink"];
  citations: FindingDetail["citations"];
}

// What each citation check flag means to a reader, as on the finding page.
const FLAG_WORDS: Record<string, string> = {
  "quote-mismatch": "quoted lines not found",
  "lines-out-of-range": "lines out of range",
  "missing-file": "file not found",
};

interface ViewWhy {
  explanation?: string;
  verdict?: string;
  description?: string;
  entryPoints?: string[];
  sourceToSink?: { file: string; line: number; description?: string }[];
  citations?: {
    file: string;
    startLine: number;
    endLine: number;
    quote?: string;
  }[];
  citationFlags?: { citation: number; flag: string }[];
}

// The service leaves a field out or empty when it has nothing.
const text = (s: string | undefined): string | null =>
  s === undefined || s === "" ? null : s;

/** Reads an item's stored `why` into the parts the finding page shows. */
export function whyEvidence(
  why: Record<string, unknown> | undefined,
): WhyEvidence {
  const w = (why ?? {}) as ViewWhy;
  const flags = new Map<number, string[]>();
  for (const f of w.citationFlags ?? []) {
    const words = FLAG_WORDS[f.flag] ?? f.flag;
    flags.set(f.citation, [...(flags.get(f.citation) ?? []), words]);
  }
  return {
    explanation: text(w.explanation),
    verdict: text(
      w.verdict?.replace(/^(confirmed|refuted|not verified):\s*/i, ""),
    ),
    flagged: flags.size,
    description: text(w.description),
    entryPoints: w.entryPoints ?? [],
    sourceToSink: (w.sourceToSink ?? []).map((s) => ({
      file: s.file,
      line: s.line,
      note: text(s.description),
    })),
    citations: (w.citations ?? []).map((c, i) => ({
      file: c.file,
      start_line: c.startLine,
      end_line: c.endLine,
      lines: (c.quote ?? "").split("\n"),
      flag: flags.get(i)?.join("; ") ?? null,
    })),
  };
}
