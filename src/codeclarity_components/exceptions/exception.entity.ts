// Why a vulnerability needs no remediation; copy of the API's ExceptionKind.
/** @public type-sync copy of an API enum: every API value stays */
export enum ExceptionKind {
  NotAffected = "not_affected",
  FalsePositive = "false_positive",
  AcceptedRisk = "accepted_risk",
}

// The five VEX justifications of a not-affected exception; copy of the API's ExceptionJustification.
/** @public type-sync copy of an API enum: every API value stays */
export enum ExceptionJustification {
  ComponentNotPresent = "component_not_present",
  VulnerableCodeNotPresent = "vulnerable_code_not_present",
  VulnerableCodeNotInExecutePath = "vulnerable_code_not_in_execute_path",
  VulnerableCodeCannotBeControlledByAdversary = "vulnerable_code_cannot_be_controlled_by_adversary",
  InlineMitigationsAlreadyExist = "inline_mitigations_already_exist",
}

// Why an exception stopped applying; copy of the API's ExceptionEndReason.
/** @public type-sync copy of an API enum: every API value stays */
export enum ExceptionEndReason {
  Revoked = "revoked",
  Expired = "expired",
}

/** How each kind reads. */
export const KIND_TEXT: Record<ExceptionKind, string> = {
  [ExceptionKind.NotAffected]: "Not affected",
  [ExceptionKind.FalsePositive]: "False positive",
  [ExceptionKind.AcceptedRisk]: "Accepted risk",
};

/** How each justification reads. */
export const JUSTIFICATION_TEXT: Record<ExceptionJustification, string> = {
  [ExceptionJustification.ComponentNotPresent]: "Component not present",
  [ExceptionJustification.VulnerableCodeNotPresent]:
    "Vulnerable code not present",
  [ExceptionJustification.VulnerableCodeNotInExecutePath]:
    "Vulnerable code not in execute path",
  [ExceptionJustification.VulnerableCodeCannotBeControlledByAdversary]:
    "Vulnerable code cannot be controlled by adversary",
  [ExceptionJustification.InlineMitigationsAlreadyExist]:
    "Inline mitigations already exist",
};

/** The exception that excepts an instance, as vulnerability lists attach it. */
export interface InstanceException {
  id: string;
  kind: ExceptionKind;
  justification: ExceptionJustification | null;
  statement: string;
  external_url: string | null;
  /** ISO timestamp; null when it never expires */
  expires_on: string | null;
  /** Null once the author's account is deleted */
  created_by_name: string | null;
  created_on: string;
}

/** An exception to record, as POST /org/:org/exceptions takes it. */
export interface NewException {
  /** Null applies it to every project of the organization */
  project_id: string | null;
  vulnerability_id: string;
  package?: string;
  ecosystem?: string | null;
  version?: string;
  kind: ExceptionKind;
  justification?: ExceptionJustification;
  statement: string;
  external_url?: string;
  expires_on?: string;
}

// Which exceptions the list shows; copy of the API's ExceptionState.
/** @public type-sync copy of an API enum: every API value stays */
export enum ExceptionState {
  Active = "active",
  Ended = "ended",
  All = "all",
}

/** An exception as the organization's Exceptions page lists it. */
export interface ExceptionView {
  id: string;
  /** Null applies it to every project of the organization */
  project_id: string | null;
  project_name: string | null;
  vulnerability_id: string;
  package: string | null;
  ecosystem: string | null;
  version: string | null;
  kind: ExceptionKind;
  justification: ExceptionJustification | null;
  statement: string;
  external_url: string | null;
  /** ISO timestamp; null when it never expires */
  expires_on: string | null;
  /** Null once the author's account is deleted */
  created_by_name: string | null;
  created_on: string;
  updated_on: string;
  ended_on: string | null;
  end_reason: ExceptionEndReason | null;
  /** Who revoked it; null while active, once expired, or once that account is deleted */
  ended_by_name: string | null;
  /** Instances of current analyses it covers */
  matched_instance_count: number;
}

/** One page of the organization's exceptions. */
export interface ExceptionList {
  data: ExceptionView[];
  page: number;
  entries_per_page: number;
  total_entries: number;
}

/** What the Exceptions page narrows the list to. */
export interface ExceptionFilters {
  state: ExceptionState;
  kind?: ExceptionKind;
  project?: string;
  expiring_within_days?: number;
  vulnerability_id?: string;
  package?: string;
}

/** What an edit changes; null removes the link or the expiry. */
export interface ExceptionEdit {
  statement: string;
  external_url: string | null;
  expires_on: string | null;
}
