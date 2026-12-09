import type { TicketStatus } from "@/codeclarity_components/tickets/tickets.entity";

// Copies of the API's AI scan enums; the umbrella type-sync check fails CI when a value is missing.
/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanStatus {
  QUEUED = "queued",
  RUNNING = "running",
  WAITING_FOR_USER = "waiting_for_user",
  FINISHED = "finished",
  STOPPED = "stopped",
  FAILED = "failed",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanMode {
  COMPANION = "companion",
  UNATTENDED = "unattended",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanCheckpointStatus {
  WAITING = "waiting",
  ANSWERED = "answered",
  UNANSWERED = "unanswered",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum FindingReviewState {
  UNREVIEWED = "unreviewed",
  CONFIRMED = "confirmed",
  FALSE_POSITIVE = "false_positive",
  ACCEPTED_RISK = "accepted_risk",
  FIXED = "fixed",
}

/** @public type-sync copy of an API enum: every API value stays */
export enum AiScanHypothesisStatus {
  PROPOSED = "proposed",
  PICKED = "picked",
  NOT_PICKED = "not-picked",
  REJECTED = "rejected",
  ITERATING = "iterating",
  // Its passes ended.
  STOPPED = "stopped",
}

/** The progress line the service keeps on the scan row; counts it cannot know yet are left out. */
interface AiScanProgress {
  stage?: string;
  probesDone?: number;
  elapsedMs?: number;
  runningMs?: number;
  driverMs?: number;
  hypothesesLeft?: number;
  // The most hypotheses triage may pick; set until it has picked.
  hypothesesCap?: number;
  hypothesesFound?: number;
  // Set during triage only; slice is the one being triaged.
  slicesDone?: number;
  slicesTotal?: number;
  slice?: { key: string; title: string };
  currentPass?: number;
  maxPasses?: number;
  estimateMs?: number;
  hypothesis?: { key: string; summary: string };
  // Tokens used so far; shown for Ollama scans, which have no cost.
  inputTokens?: number;
  outputTokens?: number;
  // When the model last finished a turn.
  lastResponseAt?: string;
}

/** A hypothesis as the Live tab lists it. */
export interface AiScanHypothesis {
  key: string;
  summary: string | null;
  focus: string;
  severity: string | null;
  confidence: string | null;
  status: AiScanHypothesisStatus;
  // Why it is suspected; only for those chosen for investigation.
  reason: string | null;
  // Its place among those still to start, from 1.
  queue: number | null;
  // Set once its passes ended.
  passes: number;
  stop: string | null;
  // Set when a person asked to skip it; it may not have taken effect yet.
  skipped_on: string | null;
  skipped_by: { id: string; name: string } | null;
  slice: { key: string; title: string };
}

/** One row of a checkpoint: a slice, hypothesis, finding or coverage gap, with its suggestion. */
interface CheckpointItem {
  id: string;
  type: string;
  summary: string;
  kind?: string;
  exposure?: string;
  entryPoints?: string;
  slice?: string;
  focus?: string;
  severity?: string;
  confidence?: string;
  verdict?: string;
  overlap?: string[];
  location?: string;
  also?: string[];
  status?: string;
  suggestion?: { action: string; rule: string };
  why?: Record<string, unknown>;
}

/** The checkpoint kinds; only a scan an older service left waiting still asks at iteration. */
export type CheckpointKind = "recon" | "triage" | "iteration" | "findings";

/** What a checkpoint showed, as the service stored it. */
interface CheckpointView {
  seq: number;
  kind: CheckpointKind;
  items: CheckpointItem[];
  slices: { id: string; title: string }[] | null;
  catalog: string[];
  hypothesis?: string;
  pass?: number;
  passMax?: number;
  progress: Record<string, unknown>;
}

export type CheckpointMark = "suggested" | "typed";

/** A checkpoint decision with a mark per decided item. */
export interface CheckpointDecision {
  kind: CheckpointKind;
  remove?: string[];
  change?: { id?: string; title: string }[];
  // recon: slices (title); triage: hypotheses (slice, focus, reason).
  add?: {
    title?: string;
    entryPoints?: string[];
    kind?: string;
    sliceId?: string;
    attackFocus?: string;
    reason?: string;
  }[];
  accept?: string[];
  reject?: string[];
  // triage: investigate only the accepted and added hypotheses.
  exact?: boolean;
  action?: string;
  accepted?: string[];
  rejected?: string[];
  guidance?: { target: { kind: string; id: string }; text: string }[];
  marks: Record<string, CheckpointMark>;
}

/** A stored decision; the service's own unattended answers carry no marks. */
export type StoredDecision = Omit<CheckpointDecision, "marks"> & {
  marks?: Record<string, CheckpointMark>;
};

/** The answer body: the decision, milliseconds since the checkpoint was shown and why sheets opened. */
export interface CheckpointAnswer {
  decision: CheckpointDecision;
  decision_ms: number;
  why_count: number;
}

/** A checkpoint as the list endpoint returns it; answered_by is null when nobody or the service answered. */
export interface AiScanCheckpoint {
  id: string;
  seq: number;
  kind: CheckpointKind;
  status: AiScanCheckpointStatus;
  view: CheckpointView;
  decision: StoredDecision | null;
  answered_by: { id: string; name: string } | null;
  answered_on: string | null;
  created_on: string;
}

export interface AiScan {
  id: string;
  mode: AiScanMode;
  status: AiScanStatus;
  stage: string | null;
  source_commit: string | null;
  progress: AiScanProgress | null;
  failure_reason: string | null;
  created_on: string;
  started_on: string | null;
  ended_on: string | null;
  analysis_id: string | null;
  finding_count?: number;
  new_finding_count?: number;
  // When the record and source archive expired; findings and decisions stay.
  record_deleted_at?: string | null;
  // When the waiting checkpoint was shown; null unless the scan waits.
  waiting_since?: string | null;
  started_by_me?: boolean;
  // Running cost and cap in USD on a hosted endpoint; null on Ollama.
  cost_usd?: number | null;
  cost_cap_usd?: number | null;
  // A queued scan's place among all queued scans, 1 being next; null unless queued.
  queue_position?: number | null;
  // The consent a hosted scan runs under; null on local endpoints.
  consent?: { id: string; given_by: string | null; given_on: string } | null;
}

/** An active scan a refused start names. */
export interface ActiveAiScan {
  id: string;
  status: AiScanStatus;
  project_id: string;
  project_name: string;
  created_on: string;
}

/** The latest finished scan of the commit a new scan would read. */
export interface AiScanEarlierRun {
  scan_id: string;
  ended_on: string;
  endpoint_name: string | null;
}

export interface AiScanDetail extends AiScan {
  latest_analysis_commit: string | null;
  link_base: string | null;
  endpoint?: Record<string, unknown> | null;
}

export interface FindingRow {
  id: string;
  key: string;
  also: string[];
  summary: string | null;
  severity: string | null;
  confidence: string | null;
  cwe: string | null;
  weakness: string | null;
  owasp: string | null;
  file: string | null;
  line: number | null;
  verdict: string | null;
  unverified: boolean;
  verifier_summary: string | null;
  citation_flags: string[];
  overlap: { key: string; by: "rule" | "model" }[];
  review_state: FindingReviewState;
  review_expires_on: string | null;
  carried_from_scan_on: string | null;
  // This scan found again what an earlier scan's finding was marked fixed for.
  found_again: boolean;
  is_new: boolean | null;
}

export interface FindingReview {
  id: string;
  state: FindingReviewState;
  note: string | null;
  expires_on: string | null;
  author: { id: string; name: string } | null;
  source: "user" | "carry_over" | "expiry" | "checkpoint" | "found_again";
  carried_from_scan_on: string | null;
  created_on: string;
}

/** The verifier's help with acting on a finding it confirmed. */
export interface FindingAdvice {
  attacker: string | null;
  impact: string | null;
  fix: string | null;
  test: string | null;
}

export interface FindingDetail extends FindingRow {
  explanation: string | null;
  source_to_sink: { file: string; line: number; note: string | null }[];
  citations: {
    file: string;
    start_line: number;
    end_line: number;
    lines: string[];
    flag: string | null;
  }[];
  verifier: { summary: string; reason: string | null } | null;
  // Null for a refuted finding and in scans from before advice.
  advice: FindingAdvice | null;
  // The ticket tracking this finding, possibly made in an earlier scan.
  ticket: { id: string; title: string; status: TicketStatus } | null;
  how_found: {
    slice: { key: string; title: string } | null;
    hypothesis: { key: string; summary: string | null; focus: string } | null;
    pass: number | null;
    verifier: string | null;
  };
  reviews: FindingReview[];
}

export interface NewFindingReview {
  state: FindingReviewState;
  note?: string;
  expires_on?: string;
}

export const AI_SCAN_STATUS_LABELS: Record<AiScanStatus, string> = {
  [AiScanStatus.QUEUED]: "Queued",
  [AiScanStatus.RUNNING]: "Running",
  [AiScanStatus.WAITING_FOR_USER]: "Waiting for an answer",
  [AiScanStatus.FINISHED]: "Finished",
  [AiScanStatus.STOPPED]: "Stopped",
  [AiScanStatus.FAILED]: "Failed",
};

export const REVIEW_STATE_LABELS: Record<FindingReviewState, string> = {
  [FindingReviewState.UNREVIEWED]: "Unreviewed",
  [FindingReviewState.CONFIRMED]: "Confirmed",
  [FindingReviewState.FALSE_POSITIVE]: "False positive",
  [FindingReviewState.ACCEPTED_RISK]: "Accepted risk",
  [FindingReviewState.FIXED]: "Fixed",
};

/** True while the scan can still change. */
export function isActiveScan(status: AiScanStatus): boolean {
  return (
    status === AiScanStatus.QUEUED ||
    status === AiScanStatus.RUNNING ||
    status === AiScanStatus.WAITING_FOR_USER
  );
}
