import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";

import type { ActiveAiScan, AiScanEarlierRun } from "./ai-scan.entity";

/** A queued scan's place, such as "3rd in queue". */
export function queuePlace(place: number): string {
  if (place <= 1) return "Next in queue";
  const tens = place % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[
          place % 10
        ] ?? "th");
  return `${place}${suffix} in queue`;
}

/** The start dialog's warning that a new scan of a scanned commit is a new run. */
export function repeatWarning(run: AiScanEarlierRun): string {
  const endpoint = run.endpoint_name ?? "an endpoint since removed";
  return `This commit was scanned on ${formatShortDate(run.ended_on)} with ${endpoint}. Results vary between runs; a new scan is a new run, not a re-check.`;
}

/** The active scans a refused start names; empty for any other error. */
export function activeScansOf(err: unknown): ActiveAiScan[] {
  if (!(err instanceof BusinessLogicError)) return [];
  const scans = err.body.active_scans;
  return Array.isArray(scans) ? (scans as ActiveAiScan[]) : [];
}
