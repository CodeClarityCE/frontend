import {
  type AiScan,
  type AiScanCheckpoint,
  AiScanCheckpointStatus,
  AiScanMode,
  AiScanStatus,
  type CheckpointKind,
  type CheckpointMark,
  isActiveScan,
  type StoredDecision,
} from "./ai-scan.entity";

// What each service step does, in a few words.
const STEP_LABELS: Record<string, string> = {
  snapshot: "Copying the source",
  recon: "Recon: splitting the project into slices",
  triage: "Triage: picking the hypotheses to iterate",
  pass: "Iteration pass",
  verify: "Verifying findings",
  merge: "Merging duplicate findings",
  citations: "Checking citations",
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
    let text = `Iteration pass ${p.currentPass}`;
    if (p.maxPasses !== undefined) text += `/${p.maxPasses}`;
    if (p.hypothesis)
      text += ` on ${p.hypothesis.key}: ${p.hypothesis.summary}`;
    return text;
  }
  return STEP_LABELS[stage] ?? (stage || "Starting");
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

/** The progress line's parts: elapsed, driver time, hypotheses left, pass, estimate and cost. */
export function progressLine(
  scan: Pick<
    AiScan,
    | "status"
    | "started_on"
    | "ended_on"
    | "progress"
    | "cost_usd"
    | "cost_cap_usd"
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
  if (p.driverMs !== undefined)
    parts.push(`Driver time ${duration(p.driverMs)}`);
  if (p.hypothesesLeft !== undefined) {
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
  else if (p.inputTokens !== undefined || p.outputTokens !== undefined) {
    parts.push(
      `Tokens ${count(p.inputTokens)} in, ${count(p.outputTokens)} out`,
    );
  }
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
  decisions: TimelineDecision[];
}

const ITERATION_ACTIONS: Record<string, string> = {
  continue: "Continue",
  stop: "Stop",
  "stop-all": "Stop all",
};

/** A past checkpoint as the Live tab's timeline shows it. */
export function timelineEntry(
  cp: AiScanCheckpoint,
  mode: AiScanMode,
): TimelineEntry {
  const view = cp.view;
  const kind = cp.kind.charAt(0).toUpperCase() + cp.kind.slice(1);
  let title = `${kind} checkpoint`;
  if (view.pass !== undefined) {
    title += `, pass ${view.pass}${view.passMax ? `/${view.passMax}` : ""}`;
  }
  return { title, decider: decider(cp, mode), decisions: decisions(cp) };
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
  const text =
    d.action === "redirect" && d.redirect
      ? `Redirected to ${list.where(d.redirect.attackFocus, d.redirect.sliceId)} (${d.redirect.reason})`
      : (ITERATION_ACTIONS[d.action ?? ""] ?? d.action ?? "");
  list.about(hypothesis, text);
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
