import type { FindingDetail } from "./ai-scan.entity";
import { explanationBlocks, type TextBlock } from "./explanation-text";
import {
  keyCitation,
  locationText,
  locationUrl,
  weaknessText,
} from "./finding-display";
import { verdictReason } from "./finding-groups";

type Item = TextBlock["items"][number];

// Code goes in backticks and stray marks are defused, so the model's text cannot mention people, add HTML or links.
function itemMarkdown(item: Item): string {
  return item
    .map((span) =>
      span.kind === "text"
        ? span.text
            .replaceAll("<", "&lt;")
            .replaceAll("@", "@​")
            .replaceAll("[", "\\[")
            .replaceAll("]", "\\]")
        : `\`${span.text.replaceAll("`", "'")}\``,
    )
    .join("");
}

function textMarkdown(text: string): string {
  return explanationBlocks(text)
    .map((b) =>
      b.kind === "list"
        ? b.items.map((item, i) => `${i + 1}. ${itemMarkdown(item)}`).join("\n")
        : b.items.map(itemMarkdown).join(" "),
    )
    .join("\n\n");
}

const lineMarkdown = (text: string): string =>
  explanationBlocks(text)
    .flatMap((b) => b.items.map(itemMarkdown))
    .join(" ");

// A fence longer than any run of backticks in the code.
function codeBlock(file: string, lines: string[]): string {
  const code = lines.join("\n");
  const longest = Math.max(
    2,
    ...(code.match(/`+/g) ?? []).map((run) => run.length),
  );
  const fence = "`".repeat(longest + 1);
  const type = /\.(\w+)$/.exec(file)?.[1] ?? "";
  return `${fence}${type}\n${code}\n${fence}`;
}

/** A finding as Markdown for an issue tracker, complete enough to fix it without opening CodeClarity. */
export function findingIssueMarkdown(
  finding: FindingDetail,
  links: {
    findingUrl: string;
    linkBase: string | null;
    commit: string | null;
  },
): string {
  const place = (file: string, line: number | null): string => {
    const where = `\`${locationText(file, line).replaceAll("`", "'")}\``;
    const url = locationUrl(links.linkBase, file, line);
    return url ? `[${where}](${url})` : where;
  };
  const out = [
    `## AI scan finding ${finding.key}: ${finding.summary ? lineMarkdown(finding.summary) : "(no summary)"}`,
  ];
  const section = (title: string, body: string | null | undefined): void => {
    if (body) out.push(`### ${title}`, body);
  };
  const { advice } = finding;

  const facts: string[] = [];
  if (finding.file)
    facts.push(`**Location:** ${place(finding.file, finding.line)}`);
  if (links.commit) facts.push(`**Scanned commit:** \`${links.commit}\``);
  const category = [weaknessText(finding), finding.owasp]
    .filter(Boolean)
    .join(", ");
  if (category) facts.push(`**Weakness:** ${category}`);
  if (finding.severity) {
    const confidence = finding.confidence
      ? ` (confidence ${finding.confidence})`
      : "";
    facts.push(`**Estimated severity:** ${finding.severity}${confidence}`);
  }
  if (facts.length > 0) out.push(facts.join("\n"));

  section("Who can attack", advice?.attacker && textMarkdown(advice.attacker));
  section("Impact", advice?.impact && textMarkdown(advice.impact));
  section(
    "Explanation",
    finding.explanation && textMarkdown(finding.explanation),
  );
  const key = keyCitation(finding);
  section(
    "Code",
    [...(key ? [key] : []), ...finding.citations.filter((c) => c !== key)]
      .filter((c) => c.flag === null)
      .map(
        (c) =>
          `${place(c.file, c.start_line)}\n\n${codeBlock(c.file, c.lines)}`,
      )
      .join("\n\n"),
  );
  section(
    "Suggested fix",
    advice?.fix &&
      `${textMarkdown(advice.fix)}\n\nThis fix comes from a language model and was not tried.`,
  );
  section("Test to add", advice?.test && textMarkdown(advice.test));
  section(
    "Source to sink",
    finding.source_to_sink
      .map((step, index) => {
        const note = step.note ? ` ${lineMarkdown(step.note)}` : "";
        return `${index + 1}. ${place(step.file, step.line)}${note}`;
      })
      .join("\n"),
  );
  if (finding.verifier)
    out.push(
      `**Verifier:** ${lineMarkdown(verdictReason(finding.verifier.summary))}`,
    );
  out.push(
    `Reported by a CodeClarity AI scan (preview); it is a suggestion from a language model and needs review: ${links.findingUrl}`,
  );
  return out.join("\n\n");
}
