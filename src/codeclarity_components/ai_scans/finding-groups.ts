// Findings by the verifier's verdict, for the findings checkpoint and the Findings tab.

import { FindingReviewState, type FindingRow } from "./ai-scan.entity";

interface Judged {
  severity?: string | null | undefined;
  confidence?: string | null | undefined;
  verdict?: string | null | undefined;
}

type VerdictKey = "confirmed" | "refuted" | "unverified";

/** The groups in the order they are shown. */
export const VERDICT_GROUPS: {
  key: VerdictKey;
  title: string;
  about: string;
}[] = [
  {
    key: "confirmed",
    title: "Confirmed by the verifier",
    about: "A separate check of the code agreed that these are real.",
  },
  {
    key: "refuted",
    title: "Refuted by the verifier",
    about: "A separate check of the code found that these do not hold.",
  },
  {
    key: "unverified",
    title: "Not verified",
    about: "These have no verdict, so read them before you decide.",
  },
];

const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};
const CONFIDENCE_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

const rank = (table: Record<string, number>, value?: string | null): number =>
  table[value?.toLowerCase() ?? ""] ?? 9;

/** By severity, then by confidence; ties keep their order. */
export function bySeverity(a: Judged, b: Judged): number {
  return (
    rank(SEVERITY_RANK, a.severity) - rank(SEVERITY_RANK, b.severity) ||
    rank(CONFIDENCE_RANK, a.confidence) - rank(CONFIDENCE_RANK, b.confidence)
  );
}

/** The verdict's group; a checkpoint says "confirmed" where a stored finding says "accepted". */
export function verdictKey(verdict: string | null | undefined): VerdictKey {
  if (verdict === "confirmed" || verdict === "accepted") return "confirmed";
  return verdict === "refuted" ? "refuted" : "unverified";
}

/** Findings by verdict, most severe first. */
export function findingGroups<T extends Judged>(
  findings: T[],
): Record<VerdictKey, T[]> {
  const groups: Record<VerdictKey, T[]> = {
    confirmed: [],
    refuted: [],
    unverified: [],
  };
  for (const f of [...findings].sort(bySeverity))
    groups[verdictKey(f.verdict)].push(f);
  return groups;
}

/** The result in a line, like "5 findings: 3 confirmed by the verifier, 2 refuted". */
export function findingsSummary(findings: Judged[]): string {
  const { confirmed, refuted, unverified } = findingGroups(findings);
  const n = findings.length;
  const parts = [
    confirmed.length > 0 && `${confirmed.length} confirmed by the verifier`,
    refuted.length > 0 &&
      `${refuted.length} refuted${confirmed.length > 0 ? "" : " by the verifier"}`,
    unverified.length > 0 && `${unverified.length} not verified`,
  ].filter(Boolean);
  return `${n} ${n === 1 ? "finding" : "findings"}: ${parts.join(", ")}`;
}

/** What a failed citation check means, in words. */
export function flaggedQuotes(n: number): string {
  return n === 1
    ? "One quote does not match its cited lines"
    : `${n} quotes do not match their cited lines`;
}

/** The verifier's sentence without the verdict it often starts with, which is shown beside it. */
export function verdictReason(summary: string): string {
  return summary.replace(/^(confirmed|refuted|not verified):\s*/i, "");
}

/** The unreviewed finding after this one in the list's order, starting over at its end. */
export function nextToReview(
  findings: FindingRow[],
  key: string,
): FindingRow | null {
  const groups = findingGroups(findings);
  const listed = VERDICT_GROUPS.flatMap((g) => groups[g.key]);
  const at = listed.findIndex((f) => f.key === key);
  return (
    [...listed.slice(at + 1), ...listed.slice(0, Math.max(at, 0))].find(
      (f) => f.review_state === FindingReviewState.UNREVIEWED,
    ) ?? null
  );
}

/** The listed findings these keys stand for; keys merged into one finding count once. */
export function listedKeys(
  keys: string[],
  findings: FindingRow[],
  self: string,
): string[] {
  const roots = keys.map(
    (key) => findings.find((f) => f.also.includes(key))?.key ?? key,
  );
  return [...new Set(roots)].filter((key) => key !== self);
}
