import type { StatusTone } from "@/base_components/page";

import { AiScanStatus } from "./ai-scan.entity";

/** The status colour of a scan; the label carries the meaning. */
export const AI_SCAN_STATUS_TONES: Record<AiScanStatus, StatusTone> = {
  [AiScanStatus.QUEUED]: "neutral",
  [AiScanStatus.RUNNING]: "neutral",
  [AiScanStatus.WAITING_FOR_USER]: "warning",
  [AiScanStatus.FINISHED]: "success",
  [AiScanStatus.STOPPED]: "neutral",
  [AiScanStatus.FAILED]: "danger",
};
