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
export enum FindingReviewState {
  UNREVIEWED = "unreviewed",
  CONFIRMED = "confirmed",
  FALSE_POSITIVE = "false_positive",
  ACCEPTED_RISK = "accepted_risk",
}

export interface AiScan {
  id: string;
  mode: AiScanMode;
  status: AiScanStatus;
  stage: string | null;
  source_commit: string | null;
  progress: Record<string, unknown> | null;
  failure_reason: string | null;
  created_on: string;
  started_on: string | null;
  ended_on: string | null;
  analysis_id: string | null;
  finding_count?: number;
  new_finding_count?: number;
  // When the record and source archive expired; findings and decisions stay.
  record_deleted_at?: string | null;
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
  citation_flags: string[];
  overlap: { key: string; by: "rule" | "model" }[];
  review_state: FindingReviewState;
  review_expires_on: string | null;
  carried_from_scan_on: string | null;
  is_new: boolean | null;
}

export interface FindingList {
  findings: FindingRow[];
  hidden: { refuted_unverified: number; reviewed: number };
  new_count: number;
}

export interface FindingReview {
  id: string;
  state: FindingReviewState;
  note: string | null;
  expires_on: string | null;
  author: { id: string; name: string } | null;
  source: "user" | "carry_over" | "expiry" | "checkpoint";
  carried_from_scan_on: string | null;
  created_on: string;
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
  how_found: {
    slice: { key: string; title: string } | null;
    hypothesis: { key: string; summary: string | null; focus: string } | null;
    pass: number | null;
    verifier: string | null;
  };
  reviews: FindingReview[];
}

export interface FindingFilters {
  show_refuted?: boolean;
  show_reviewed?: boolean;
  new_only?: boolean;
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
};

/** True while the scan can still change. */
export function isActiveScan(status: AiScanStatus): boolean {
  return (
    status === AiScanStatus.QUEUED ||
    status === AiScanStatus.RUNNING ||
    status === AiScanStatus.WAITING_FOR_USER
  );
}
