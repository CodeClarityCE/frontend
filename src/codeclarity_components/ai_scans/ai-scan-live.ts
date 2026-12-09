import {
  type AiScan,
  type AiScanCheckpoint,
  AiScanCheckpointStatus,
  type AiScanHypothesis,
  AiScanHypothesisStatus,
  AiScanMode,
  AiScanStatus,
  type CheckpointKind,
  type CheckpointMark,
  isActiveScan,
  type StoredDecision,
} from "./ai-scan.entity";

// What each service step does, in a few words.
const STEP_LABELS: Record<string, string> = {
  snapshot: "Recon: copying the source",
  recon: "Recon: splitting the project into slices",
  triage: "Triage: picking the hypotheses to investigate",
  pass: "Investigation",
  verify: "Investigation: verifying findings",
  merge: "Findings: merging duplicates",
  citations: "Findings: checking citations",
  apply: "Applying the checkpoint's decisions",
  finish: "Finishing",
  stop: "Stopping after the current step",
};

/** The step a scan is on, in words; null once it ended. */
export function currentStep(
  scan: Pick<AiScan, "status" | "stage" | "progress"> &
    Partial<Pick<AiScan, "started_on">>,
): string | null {
  if (!isActiveScan(scan.status)) return null;
  if (isResuming(scan)) {
    return "Answer saved, waiting for a free scan slot to go on";
  }
  if (scan.status === AiScanStatus.QUEUED) return "Queued for a free scan slot";
  const stage = scan.stage ?? "";
  if (stage.startsWith("checkpoint:")) {
    return `Waiting for an answer at the ${stage.slice("checkpoint:".length)} checkpoint`;
  }
  const p = scan.progress;
  if (stage === "pass" && p?.currentPass !== undefined) {
    let text = `Investigation: pass ${p.currentPass}`;
    if (p.maxPasses !== undefined) text += `/${p.maxPasses}`;
    if (p.hypothesis)
      text += ` on ${p.hypothesis.key}: ${p.hypothesis.summary}`;
    return text;
  }
  const triage = triageProgress(scan);
  if (triage) return `Triage: slice ${triage.current} of ${triage.total}`;
  return STEP_LABELS[stage] ?? (stage || "Starting");
}

/** The chosen hypotheses: the one being investigated, those to come in order, and those done. */
export function hypothesisQueue(
  hypotheses: AiScanHypothesis[],
): Record<"now" | "next" | "done", AiScanHypothesis[]> {
  const of = (status: AiScanHypothesisStatus): AiScanHypothesis[] =>
    hypotheses.filter((h) => h.status === status);
  return {
    now: of(AiScanHypothesisStatus.ITERATING),
    next: of(AiScanHypothesisStatus.PICKED).sort(
      (a, b) => (a.queue ?? 0) - (b.queue ?? 0),
    ),
    done: of(AiScanHypothesisStatus.STOPPED),
  };
}

// Why a hypothesis's passes ended.
const STOP_LABELS: Record<string, string> = {
  "verifier-accepted": "the verifier accepted a finding",
  "nothing-new": "nothing new came up",
  "pass-max": "all passes used",
  "user-stopped": "stopped by a person",
};

/** How a hypothesis ended, like "6 passes, nothing new came up". */
export function endedText(
  h: Pick<AiScanHypothesis, "passes" | "stop" | "skipped_by">,
): string {
  const passes = `${h.passes} ${h.passes === 1 ? "pass" : "passes"}`;
  if (h.stop === "user-skipped") {
    const by = h.skipped_by ? ` by ${h.skipped_by.name}` : "";
    return h.passes === 0 ? `Skipped${by}` : `Skipped${by} after ${passes}`;
  }
  return [passes, STOP_LABELS[h.stop ?? ""]].filter(Boolean).join(", ");
}

/** How far triage is while it runs; null in any other step. */
export function triageProgress(
  scan: Pick<AiScan, "status" | "stage" | "progress">,
): {
  done: number;
  current: number;
  total: number;
  slice: { key: string; title: string } | null;
} | null {
  const { slicesDone: done, slicesTotal: total, slice } = scan.progress ?? {};
  if (scan.status !== AiScanStatus.RUNNING || scan.stage !== "triage")
    return null;
  if (done === undefined || !total) return null;
  return {
    done,
    current: Math.min(done + 1, total),
    total,
    slice: slice ?? null,
  };
}

/** True for a scan that started, was answered and queues again for a free slot. */
export function isResuming(
  scan: Pick<AiScan, "status"> & Partial<Pick<AiScan, "started_on">>,
): boolean {
  return scan.status === AiScanStatus.QUEUED && !!scan.started_on;
}

/** A duration as "1 h 12 min", "4 min" or "45 s". */
function duration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

const usd = (n: number): string => `$${n.toFixed(2)}`;

const count = (n: number | undefined): string =>
  (n ?? 0).toLocaleString("en-US");

/** A hosted scan's running cost against its cap, like "$3.46 of $25.00"; null on Ollama. */
export function costText(
  scan: Pick<AiScan, "cost_usd" | "cost_cap_usd">,
): string | null {
  if (typeof scan.cost_cap_usd !== "number") return null;
  return `${usd(scan.cost_usd ?? 0)} of ${usd(scan.cost_cap_usd)}`;
}

/** The tokens an Ollama scan used, like "12,345 in, 678 out"; null on a hosted one, which has a cost. */
export function tokensText(
  scan: Pick<AiScan, "progress" | "cost_usd" | "cost_cap_usd">,
): string | null {
  const p = scan.progress;
  if (costText(scan) || !(p?.inputTokens || p?.outputTokens)) return null;
  return `${count(p.inputTokens)} in, ${count(p.outputTokens)} out`;
}

const time = (date: string | null | undefined): number =>
  date ? new Date(date).getTime() : 0;

/** When the model last answered; null unless the scan is running. */
export function modelActivity(
  scan: Pick<AiScan, "status" | "mode" | "progress">,
  checkpoints: Pick<AiScanCheckpoint, "answered_on">[],
  now: Date,
): string | null {
  if (scan.status !== AiScanStatus.RUNNING) return null;
  const last = time(scan.progress?.lastResponseAt);
  // Time a person took to answer is not the model's, so silence counts from the answer.
  const resumed =
    scan.mode === AiScanMode.COMPANION
      ? Math.max(0, ...checkpoints.map((cp) => time(cp.answered_on)))
      : 0;
  if (resumed > last) {
    return `No model response since the last answer, ${duration(now.getTime() - resumed)} ago`;
  }
  return last
    ? `Last model response ${duration(now.getTime() - last)} ago`
    : "No model response yet";
}

/** The progress line's parts: elapsed, time waiting for people, hypotheses, pass, estimate and cost. */
export function progressLine(
  scan: Pick<
    AiScan,
    | "status"
    | "started_on"
    | "ended_on"
    | "progress"
    | "cost_usd"
    | "cost_cap_usd"
    | "waiting_since"
  >,
  now: Date,
): string[] {
  if (!scan.started_on) return [];
  const p = scan.progress ?? {};
  const active = isActiveScan(scan.status);
  // The row is written after each step, so a running scan's elapsed time is counted here.
  const elapsed = active
    ? now.getTime() - new Date(scan.started_on).getTime()
    : (p.elapsedMs ?? 0);
  const parts = [`Elapsed ${duration(elapsed)}`];
  // The stored time ends where the current wait began.
  const waited =
    (p.driverMs ?? 0) +
    (scan.waiting_since ? now.getTime() - time(scan.waiting_since) : 0);
  if (waited >= 1000) parts.push(`Waiting for you ${duration(waited)}`);
  if (active && p.hypothesesCap !== undefined) {
    parts.push(`Up to ${p.hypothesesCap} hypotheses will be investigated`);
  } else if (p.hypothesesLeft !== undefined) {
    const n = p.hypothesesLeft;
    parts.push(`${n} ${n === 1 ? "hypothesis" : "hypotheses"} left`);
  }
  if (active && p.currentPass !== undefined && p.maxPasses !== undefined) {
    parts.push(`Pass ${p.currentPass} of ${p.maxPasses}`);
  }
  if (active && p.estimateMs !== undefined) {
    parts.push(`About ${duration(p.estimateMs)} left`);
  }
  const cost = costText(scan);
  if (cost) parts.push(`Cost ${cost}`);
  return parts;
}

/** One decision in the timeline: the item it is about, what was decided and its mark. */
export interface TimelineDecision {
  id: string | null;
  summary: string | null;
  text: string;
  mark: CheckpointMark | null;
}

export interface TimelineEntry {
  title: string;
  decider: string;
  /** Several decisions in a few words, like "3 accepted, 47 rejected"; null when one says it all. */
  counts: string | null;
  decisions: TimelineDecision[];
}

const ITERATION_ACTIONS: Record<string, string> = {
  continue: "Investigate",
  stop: "Skip",
  "stop-all": "Skip all that are left",
};

/** A past checkpoint as the Live tab's timeline shows it. */
export function timelineEntry(
  cp: AiScanCheckpoint,
  mode: AiScanMode,
): TimelineEntry {
  const view = cp.view;
  const kind = cp.kind.charAt(0).toUpperCase() + cp.kind.slice(1);
  let title = `${kind} checkpoint`;
  // Only older scans asked again after the first pass.
  if (view.pass !== undefined && view.pass > 1) {
    title += `, pass ${view.pass}${view.passMax ? `/${view.passMax}` : ""}`;
  }
  const list = decisions(cp);
  return {
    title,
    decider: decider(cp, mode),
    counts: list.length > 1 ? counts(cp) : null,
    decisions: list,
  };
}

function counts(cp: AiScanCheckpoint): string {
  const d = cp.decision;
  const notes = d?.guidance?.length ?? 0;
  const parts: [number | undefined, string][] = [
    [d?.remove?.length, "removed"],
    [d?.change?.length, "changed"],
    [d?.accept?.length, "accepted"],
    [d?.reject?.length, "rejected"],
    [d?.accepted?.length, "confirmed"],
    [d?.rejected?.length, "false positive"],
    [d?.add?.length, "added"],
    [notes, notes === 1 ? "note" : "notes"],
  ];
  const text = parts.filter(([n]) => n).map(([n, word]) => `${n} ${word}`);
  if (d?.kind === "iteration") {
    const action = ITERATION_ACTIONS[d.action ?? ""] ?? d.action ?? "";
    text.unshift(`${cp.view.hypothesis ?? ""}: ${action}`);
  }
  return text.join(", ");
}

function decider(cp: AiScanCheckpoint, mode: AiScanMode): string {
  if (
    cp.status === AiScanCheckpointStatus.WAITING ||
    cp.status === AiScanCheckpointStatus.UNANSWERED
  ) {
    return "Not answered";
  }
  if (cp.answered_by) return cp.answered_by.name;
  // The service answers an unattended scan's checkpoints itself; otherwise the person's account is gone.
  return mode === AiScanMode.UNATTENDED
    ? "The scan (unattended)"
    : "A former member";
}

// Collects timeline decisions for one checkpoint.
class DecisionList {
  readonly out: TimelineDecision[] = [];
  private readonly summaries: Map<string, string>;
  private readonly slices: Map<string, string>;

  constructor(
    cp: AiScanCheckpoint,
    private readonly d: StoredDecision,
  ) {
    this.summaries = new Map(cp.view.items.map((i) => [i.id, i.summary]));
    this.slices = new Map((cp.view.slices ?? []).map((s) => [s.id, s.title]));
  }

  about(id: string, text: string): void {
    this.out.push({
      id,
      summary: this.summaries.get(id) ?? null,
      text,
      mark: this.d.marks?.[id] ?? null,
    });
  }

  // Free text a person wrote: a guidance note on an item, or an added hypothesis.
  typed(id: string | null, text: string): void {
    const summary = id === null ? null : (this.summaries.get(id) ?? null);
    this.out.push({ id, summary, text, mark: "typed" });
  }

  note(text: string): void {
    this.out.push({ id: null, summary: null, text, mark: null });
  }

  where(focus: string, sliceId?: string): string {
    return sliceId
      ? `${focus} in ${this.slices.get(sliceId) ?? sliceId}`
      : focus;
  }

  // Lists each id with the same text, or the fallback note when nothing was decided.
  each(groups: [string[] | undefined, string][], none?: string): void {
    for (const [ids, text] of groups) {
      for (const id of ids ?? []) this.about(id, text);
    }
    if (none && this.out.length === 0) this.note(none);
  }
}

function recon(list: DecisionList, d: StoredDecision): void {
  list.each([[d.remove, "Removed"]]);
  for (const c of d.change ?? []) list.about(c.id ?? "", "Changed");
  for (const a of d.add ?? []) list.note(`Added a slice: ${a.title ?? ""}`);
  if (list.out.length === 0) list.note("Kept every slice");
}

function triage(list: DecisionList, d: StoredDecision): void {
  list.each([
    [d.accept, "Accepted"],
    [d.reject, "Rejected"],
  ]);
  for (const a of d.add ?? []) {
    const where = list.where(a.attackFocus ?? "", a.sliceId);
    list.typed(null, `Added a hypothesis: ${where} (${a.reason ?? ""})`);
  }
  if (list.out.length === 0) list.note("Went on with the suggested picks");
}

function iteration(
  list: DecisionList,
  d: StoredDecision,
  cp: AiScanCheckpoint,
): void {
  const hypothesis = cp.view.hypothesis ?? "";
  list.about(hypothesis, ITERATION_ACTIONS[d.action ?? ""] ?? d.action ?? "");
}

function findings(list: DecisionList, d: StoredDecision): void {
  list.each(
    [
      [d.accepted, "Accepted as Confirmed"],
      [d.rejected, "Rejected as False positive"],
    ],
    "No findings reviewed",
  );
}

const BY_KIND: Record<
  CheckpointKind,
  (list: DecisionList, d: StoredDecision, cp: AiScanCheckpoint) => void
> = { recon, triage, iteration, findings };

function decisions(cp: AiScanCheckpoint): TimelineDecision[] {
  const d = cp.decision;
  if (!d) return [];
  const list = new DecisionList(cp, d);
  BY_KIND[d.kind](list, d, cp);
  for (const g of d.guidance ?? []) list.typed(g.target.id, `Note: ${g.text}`);
  return list.out;
}
