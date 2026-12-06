import { SEVERITY_LEVELS, type SeverityLevel } from "@/utils/severity";

import type { FindingRow } from "./ai-scan.entity";

/** The finding's estimated severity on the shared ramp, or null when the model gave none. */
export function aiFindingSeverity(
  severity: string | null,
): SeverityLevel | null {
  const level = SEVERITY_LEVELS.find((l) => l === severity?.toLowerCase());
  return level && level !== "none" ? level : null;
}

/** "file:line", or just the file when the line is unknown. */
export function locationText(file: string, line: number | null): string {
  return line === null ? file : `${file}:${line}`;
}

/** A link to the line at the scanned commit, when the project comes from GitHub or GitLab. */
export function locationUrl(
  linkBase: string | null,
  file: string,
  line: number | null,
): string | null {
  if (!linkBase) return null;
  const path = file.split("/").map(encodeURIComponent).join("/");
  return `${linkBase}${path}${line === null ? "" : `#L${line}`}`;
}

/** The verifier badge's words. */
export function verifierLabel(
  finding: Pick<FindingRow, "verdict" | "unverified">,
): string {
  if (finding.unverified || finding.verdict === null) return "Unverified";
  return finding.verdict === "refuted"
    ? "Verifier refuted"
    : "Verifier accepted";
}

/** Overlap marks such as "= F2" for a rule match and "~ F11" for the model's. */
export function overlapMarks(finding: Pick<FindingRow, "overlap">): string[] {
  return finding.overlap.map((o) => `${o.by === "rule" ? "=" : "~"} ${o.key}`);
}

/** "SQL Injection (CWE-89)", the CWE alone, or null. */
export function weaknessText(
  finding: Pick<FindingRow, "weakness" | "cwe">,
): string | null {
  if (finding.weakness && finding.cwe)
    return `${finding.weakness} (${finding.cwe})`;
  return finding.weakness ?? finding.cwe;
}
