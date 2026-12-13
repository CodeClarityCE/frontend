import { SEVERITY_LEVELS, type SeverityLevel } from "@/utils/severity";

import type { FindingDetail, FindingRow } from "./ai-scan.entity";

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

// A relative path inside the repository: the model's paths are not trusted.
function isRepoPath(file: string): boolean {
  if (file === "" || file.startsWith("/") || /[\\`\n\r\t]/.test(file))
    return false;
  return file.split("/").every((part) => part !== ".." && part !== ".");
}

/** A link to the line at the scanned commit, when the project comes from GitHub or GitLab. */
export function locationUrl(
  linkBase: string | null,
  file: string,
  line: number | null,
): string | null {
  if (!linkBase || !isRepoPath(file)) return null;
  const path = file.split("/").map(encodeURIComponent).join("/");
  return `${linkBase}${path}${line === null ? "" : `#L${line}`}`;
}

/** "SQL Injection (CWE-89)", the CWE alone, or null. */
export function weaknessText(
  finding: Pick<FindingRow, "weakness" | "cwe">,
): string | null {
  if (finding.weakness && finding.cwe)
    return `${finding.weakness} (${finding.cwe})`;
  return finding.weakness ?? finding.cwe;
}

/** The quote that shows the flaw best: the one at the finding's line, else the next one in its file. */
export function keyCitation(
  finding: Pick<FindingDetail, "file" | "line" | "citations">,
): FindingDetail["citations"][number] | null {
  const matched = finding.citations.filter((c) => c.flag === null);
  const line = finding.line ?? 0;
  const inFile = matched
    .filter((c) => c.file === finding.file && c.end_line >= line)
    .sort((a, b) => a.start_line - b.start_line);
  return inFile[0] ?? matched[0] ?? null;
}
