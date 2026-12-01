/** Which list of available updates to read. */
export enum UpdatesTab {
  Eligible = "eligible",
  Held = "held",
}

/** What a row of the list updates. */
export enum UpdateRowKind {
  Package = "package",
}

export enum UpdateEcosystem {
  Npm = "npm",
  Packagist = "packagist",
}

/** Which of a package's two targets a row offers. */
export enum UpdateTargetKind {
  /** The newest eligible version in the resolved major */
  SameMajor = "same_major",
  /** The newest eligible version overall, in a later major */
  Latest = "latest",
}

/** How far a target is from the resolved version; 0.x minors count as majors. */
export enum VersionJump {
  Major = "major",
  Minor = "minor",
  Patch = "patch",
}

/** Whether a workspace takes an update in its lockfile alone or must edit its manifest. */
export enum UpdateChange {
  Lockfile = "lockfile",
  Manifest = "manifest",
}

export const UpdateChangeLabels: Record<UpdateChange, string> = {
  [UpdateChange.Lockfile]: "Lockfile only",
  [UpdateChange.Manifest]: "Manifest change",
};

export const UpdateTargetKindLabels: Record<UpdateTargetKind, string> = {
  [UpdateTargetKind.SameMajor]: "Same major",
  [UpdateTargetKind.Latest]: "Latest",
};

/** One package a row updates, with its versions across the row's projects. */
export interface AvailableUpdateMember {
  package: string;
  ecosystem: UpdateEcosystem;
  /** Oldest first */
  resolved_versions: string[];
  target_version: string;
  published_on: string;
  jump: VersionJump;
}

/** How one workspace of a project takes the update. */
export interface AvailableUpdateWorkspace {
  workspace: string;
  resolved_version: string;
  constraint: string | null;
  dev: boolean;
  change: UpdateChange;
  /** Null when the analysis names no package manager with commands */
  command: string | null;
  manifest_edit: { file: string; text: string } | null;
}

export interface AvailableUpdateProject {
  project_id: string;
  project_name: string;
  workspaces: AvailableUpdateWorkspace[];
}

/** What a hold's bound is: after it, the held update comes back. */
export enum HoldBoundKind {
  /** The held version only */
  Version = "version",
  /** The held version's major line */
  Major = "major",
  /** Until a date */
  Date = "date",
}

/** An active hold, as the Held tab shows it. */
export interface UpdateHold {
  id: string;
  /** Null when the hold applies to every project */
  project_id: string | null;
  project_name: string | null;
  package: string | null;
  ecosystem: UpdateEcosystem | null;
  update_group_id: string | null;
  held_version: string;
  bound_kind: HoldBoundKind;
  /** Set only for a date bound */
  bound_date: string | null;
  reason: string;
  external_url: string | null;
  /** Null once the author's account is deleted */
  created_by_name: string | null;
  created_on: string;
}

/** A hold to place on the update of a package. */
export interface NewUpdateHold {
  package: string;
  ecosystem: UpdateEcosystem;
  /** Every project of the organization when absent */
  project_id?: string;
  held_version: string;
  bound_kind: HoldBoundKind;
  /** ISO date, for a date bound */
  bound_date?: string;
  reason: string;
  external_url?: string;
}

/** One update across the organization's projects. */
export interface AvailableUpdate {
  key: string;
  kind: UpdateRowKind;
  target_kind: UpdateTargetKind;
  members: AvailableUpdateMember[];
  eligible_on: string;
  project_count: number;
  projects: AvailableUpdateProject[];
  /** The hold keeping the row in the Held tab; null in the other tabs */
  hold: UpdateHold | null;
}

export interface AvailableUpdatesList {
  /** Newest eligibility date first */
  rows: AvailableUpdate[];
}
