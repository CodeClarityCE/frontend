import type { FindingDetail } from "./ai-scan.entity";
import { locationText, weaknessText } from "./finding-display";

/** A finding as Markdown for an issue tracker: summary, location, steps, verifier summary and a link back. */
export function findingIssueMarkdown(
  finding: FindingDetail,
  links: { findingUrl: string; locationUrl: string | null },
): string {
  const lines = [
    `## AI scan finding ${finding.key}: ${finding.summary ?? "(no summary)"}`,
    "",
  ];
  const facts: string[] = [];
  if (finding.file) {
    const where = `\`${locationText(finding.file, finding.line)}\``;
    facts.push(
      `**Location:** ${links.locationUrl ? `[${where}](${links.locationUrl})` : where}`,
    );
  }
  const weakness = weaknessText(finding);
  const category = [weakness, finding.owasp].filter(Boolean).join(", ");
  if (category) facts.push(`**Weakness:** ${category}`);
  if (finding.severity) {
    const confidence = finding.confidence
      ? ` (confidence ${finding.confidence})`
      : "";
    facts.push(`**Estimated severity:** ${finding.severity}${confidence}`);
  }
  if (facts.length > 0) lines.push(...facts, "");
  if (finding.source_to_sink.length > 0) {
    lines.push("### Source to sink", "");
    finding.source_to_sink.forEach((step, index) => {
      const note = step.note ? ` ${step.note}` : "";
      lines.push(
        `${index + 1}. \`${locationText(step.file, step.line)}\`${note}`,
      );
    });
    lines.push("");
  }
  if (finding.verifier)
    lines.push(`**Verifier:** ${finding.verifier.summary}`, "");
  lines.push(
    `Reported by a CodeClarity AI scan (preview); it is a suggestion from a language model and needs review: ${links.findingUrl}`,
  );
  return lines.join("\n");
}
