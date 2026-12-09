import { type AiScan, AiScanStatus } from "./ai-scan.entity";
import { isResuming, triageProgress } from "./ai-scan-live";

/** The four steps of a scan, as the stepper shows them. */
export const SCAN_STEPS = [
  { title: "Recon", about: "Splits the project into slices" },
  { title: "Triage", about: "Lists possible weaknesses to check" },
  { title: "Investigation", about: "Examines each one and verifies findings" },
  { title: "Findings", about: "Merges duplicates for your review" },
] as const;

const STEP_OF_STAGE: Record<string, number> = {
  snapshot: 1,
  recon: 1,
  "checkpoint:recon": 1,
  triage: 2,
  "checkpoint:triage": 2,
  pass: 3,
  verify: 3,
  "checkpoint:iteration": 3,
  merge: 4,
  citations: 4,
  "checkpoint:findings": 4,
  finish: 4,
};

// Where a saved answer takes the scan; an iteration answer stays in the investigation.
const STEP_AFTER_ANSWER: Record<string, number> = {
  "checkpoint:recon": 2,
  "checkpoint:triage": 3,
};

type Scan = Pick<AiScan, "status" | "stage" | "progress"> &
  Partial<Pick<AiScan, "started_on">>;

/** The step an active scan is on, from 1; 0 while it waits for its first slot. */
export function scanStep(scan: Scan): number {
  if (scan.status === AiScanStatus.QUEUED && !isResuming(scan)) return 0;
  const stage = scan.stage ?? "";
  if (STEP_OF_STAGE[stage]) return STEP_OF_STAGE[stage];
  // Applying an answer or stopping: the progress still says what came before.
  const p = scan.progress ?? {};
  const before = p.stage ?? "";
  if (stage === "apply" && STEP_AFTER_ANSWER[before])
    return STEP_AFTER_ANSWER[before];
  if (STEP_OF_STAGE[before]) return STEP_OF_STAGE[before];
  if (p.hypothesesCap !== undefined) return p.slicesTotal ? 2 : 1;
  if (p.hypothesesLeft === undefined) return 1;
  return p.hypothesesLeft > 0 || p.hypothesis ? 3 : 4;
}

/** What the current step is doing, in a few words; null when its description says it all. */
export function stepDetail(scan: Scan): string | null {
  if (isResuming(scan)) return "Waiting for a free scan slot";
  if (scan.stage === "stop") return "Stopping";
  const triage = triageProgress(scan);
  if (triage) return `Slice ${triage.current} of ${triage.total}`;
  const p = scan.progress;
  if (scanStep(scan) !== 3 || !p?.hypothesis) return null;
  const pass =
    p.currentPass !== undefined && p.maxPasses !== undefined
      ? `, pass ${p.currentPass} of up to ${p.maxPasses}`
      : "";
  return `${p.hypothesis.key}${pass}`;
}
