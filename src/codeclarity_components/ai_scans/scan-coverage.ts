import {
  type AiScanHypothesis,
  AiScanHypothesisStatus,
} from "./ai-scan.entity";

/** How much an ended scan looked into, like "6 of 90 suspected flaws were investigated (84 not picked).". */
export function coverageText(hypotheses: AiScanHypothesis[]): string | null {
  if (hypotheses.length === 0) return null;
  const counts = {
    investigated: 0,
    skipped: 0,
    notReached: 0,
    notPicked: 0,
    rejected: 0,
  };
  for (const h of hypotheses) {
    if (h.stop === "user-skipped") counts.skipped++;
    else if (h.status === AiScanHypothesisStatus.REJECTED) counts.rejected++;
    else if (h.status === AiScanHypothesisStatus.NOT_PICKED) counts.notPicked++;
    else if (h.status === AiScanHypothesisStatus.PICKED) counts.notReached++;
    else counts.investigated++;
  }
  const rest = [
    counts.skipped > 0 && `${counts.skipped} skipped`,
    counts.notReached > 0 && `${counts.notReached} not reached`,
    counts.notPicked > 0 && `${counts.notPicked} not picked`,
    counts.rejected > 0 && `${counts.rejected} rejected`,
  ].filter((part) => part !== false);
  const total = hypotheses.length;
  const said = `${counts.investigated} of ${total} suspected ${total === 1 ? "flaw was" : "flaws were"} investigated`;
  return rest.length > 0 ? `${said} (${rest.join(", ")}).` : `${said}.`;
}
