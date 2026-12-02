/** Which list of available updates to read. */
export enum UpdatesTab {
  Eligible = "eligible",
  /** Updates whose newer versions are all younger than the minimum release age */
  TooNew = "too_new",
  Held = "held",
}

/** What a row of the list updates. */
export enum UpdateRowKind {
  Package = "package",
  /** The packages of an update group, taken together */
  Group = "group",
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

/** How closely to look at an update before taking it. */
export enum ImpactLevel {
  Low = "low",
  Review = "review",
  High = "high",
}

/** Why an update has its impact level. */
export enum ImpactReason {
  MajorJump = "major_jump",
  LicenseChange = "license_change",
  InstallScripts = "install_scripts",
  VulnerableTarget = "vulnerable_target",
  MinorJump = "minor_jump",
  NewDependencies = "new_dependencies",
  PatchJump = "patch_jump",
  DevOnly = "dev_only",
}

export const ImpactLevelLabels: Record<ImpactLevel, string> = {
  [ImpactLevel.Low]: "Low impact",
  [ImpactLevel.Review]: "Review",
  [ImpactLevel.High]: "High impact",
};

export const ImpactReasonLabels: Record<ImpactReason, string> = {
  [ImpactReason.MajorJump]: "Prod major jump",
  [ImpactReason.LicenseChange]: "Licence change",
  [ImpactReason.InstallScripts]: "New install scripts",
  [ImpactReason.VulnerableTarget]: "Target is vulnerable",
  [ImpactReason.MinorJump]: "Prod minor jump",
  [ImpactReason.NewDependencies]: "New dependencies",
  [ImpactReason.PatchJump]: "Prod patch jump",
  [ImpactReason.DevOnly]: "Dev only",
};

export const UpdateChangeLabels: Record<UpdateChange, string> = {
  [UpdateChange.Lockfile]: "Lockfile only",
  [UpdateChange.Manifest]: "Manifest change",
};

export const UpdateTargetKindLabels: Record<UpdateTargetKind, string> = {
  [UpdateTargetKind.SameMajor]: "Same major",
  [UpdateTargetKind.Latest]: "Latest",
};

/** What a source changes compare link was built from. */
export enum SourceChangesBasis {
  /** The commits the two versions were published from */
  Commits = "commits",
  /** The versions' tags, guessed with a `v` prefix */
  Tags = "tags",
}

/** A compare link to a member's source changes on its repository. */
interface SourceChanges {
  url: string;
  host: "github" | "gitlab";
  built_from: SourceChangesBasis;
}

/** One package a row updates, with its versions across the row's projects. */
interface AvailableUpdateMember {
  package: string;
  ecosystem: UpdateEcosystem;
  /** Oldest first */
  resolved_versions: string[];
  target_version: string;
  published_on: string;
  jump: VersionJump;
  /** The releases page on GitHub or GitLab, else the homepage */
  changelog_url: string | null;
  /** Compare link from the oldest resolved version to the target; null without a known repository */
  source_changes?: SourceChanges | null;
  /** `npm diff` command for the published changes; null outside npm */
  published_changes_command?: string | null;
  /** Direct dependencies the target adds, by name */
  new_dependencies: string[];
}

/** How one workspace of a project takes the update. */
export interface AvailableUpdateWorkspace {
  workspace: string;
  /** The package the command updates; a group row has one entry per member */
  package: string;
  resolved_version: string;
  constraint: string | null;
  dev: boolean;
  change: UpdateChange;
  /** Null when the analysis names no package manager with commands */
  command: string | null;
  manifest_edit: { file: string; text: string } | null;
}

interface AvailableUpdateProject {
  project_id: string;
  project_name: string;
  workspaces: AvailableUpdateWorkspace[];
  /** Its current analysis is older than the organization's freshness threshold */
  stale: boolean;
}

/** A newer version that is still younger than the minimum release age. */
interface TooNewNote {
  version: string;
  eligible_on: string;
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

/** The target a group hold holds for one member of the group. */
interface HeldMemberVersion {
  package: string;
  ecosystem: UpdateEcosystem;
  version: string;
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
  update_group_name: string | null;
  /** The held target of a package hold; null for a group hold */
  held_version: string | null;
  /** The held target of each member of a group hold; null for a package hold */
  held_versions: HeldMemberVersion[] | null;
  bound_kind: HoldBoundKind;
  /** Set only for a date bound */
  bound_date: string | null;
  reason: string;
  external_url: string | null;
  /** Null once the author's account is deleted */
  created_by_name: string | null;
  created_on: string;
}

/** A hold to place on the update of a package, or of a whole update group. */
export type NewUpdateHold = (
  | { package: string; ecosystem: UpdateEcosystem; held_version: string }
  | { update_group_id: string; held_versions: HeldMemberVersion[] }
) & {
  /** Every project of the organization when absent */
  project_id?: string;
  bound_kind: HoldBoundKind;
  /** ISO date, for a date bound */
  bound_date?: string;
  reason: string;
  external_url?: string;
};

/** One update across the organization's projects. */
export interface AvailableUpdate {
  key: string;
  kind: UpdateRowKind;
  /** The update group of a group row; null for a package row */
  update_group_id: string | null;
  update_group_name: string | null;
  target_kind: UpdateTargetKind;
  members: AvailableUpdateMember[];
  eligible_on: string;
  /** The highest across the row's projects */
  impact: ImpactLevel;
  /** The reasons that set the level */
  impact_reasons: ImpactReason[];
  resolved_vulnerability_count: number;
  /** The worst resolved vulnerability, as Fix next links it; null when none */
  resolved_vulnerability_id: string | null;
  /** The newest version above the target that is still too new */
  too_new_note: TooNewNote | null;
  project_count: number;
  projects: AvailableUpdateProject[];
  /** The hold keeping the row in the Held tab; null in the other tabs */
  hold: UpdateHold | null;
  /** Became eligible in the last 24 hours */
  is_new: boolean;
  /** Projects declaring the package that already resolve the target or later */
  done_count: number;
  /** Projects declaring the package, done or not */
  total_count: number;
}

export interface AvailableUpdatesList {
  /** Newest eligibility date first */
  rows: AvailableUpdate[];
  /** The oldest registry fetch among the packages read; null when none was fetched */
  versions_as_of: string | null;
  /** How many updates the too new list holds for the same filter */
  too_new_count?: number;
  /** The earliest date a too new update becomes eligible; null when none is too new */
  too_new_eligible_on?: string | null;
}

/** Packages an organization updates together, by package name patterns. */
export interface UpdateGroup {
  id: string;
  name: string;
  /** Glob-style: "*" matches any run of characters, "?" one */
  patterns: string[];
  /** Null once the author's account is deleted */
  created_by_name: string | null;
  created_on: string;
  updated_on: string;
}

/** What creating or editing a group saves. */
export interface UpdateGroupBody {
  name: string;
  patterns: string[];
}

/** What the packages of a suggested update group share. */
export enum UpdateGroupSuggestionSource {
  Scope = "scope",
  Repository = "repository",
}

export const UpdateGroupSuggestionSourceLabels: Record<
  UpdateGroupSuggestionSource,
  string
> = {
  [UpdateGroupSuggestionSource.Scope]: "Shared npm scope",
  [UpdateGroupSuggestionSource.Repository]: "Shared source repository",
};

/** A candidate update group an admin may accept, edit or dismiss. */
export interface UpdateGroupSuggestion {
  /** "scope:<scope>" or "repository:<url>" */
  key: string;
  source: UpdateGroupSuggestionSource;
  name: string;
  patterns: string[];
  /** The declared packages it groups, by name */
  packages: string[];
}

/** A project count in words: "1 project", "3 projects". */
export function projectCountLabel(count: number): string {
  return count === 1 ? "1 project" : `${count} projects`;
}

/** What a row is named by: its update group, else its package. */
export function rowName(row: AvailableUpdate): string {
  return row.update_group_name ?? row.members[0]!.package;
}

/** A row in a few words: "lodash 4.17.21", or "Linting same major" for an update group. */
export function rowLabel(row: AvailableUpdate): string {
  const member = row.members[0]!;
  return row.update_group_name
    ? `${row.update_group_name} ${UpdateTargetKindLabels[row.target_kind].toLowerCase()}`
    : `${member.package} ${member.target_version}`;
}
