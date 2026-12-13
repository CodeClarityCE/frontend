import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  AiScan,
  AiScanCheckpoint,
  AiScanDetail,
  AiScanEarlierRun,
  AiScanHypothesis,
  AiScanMode,
  CheckpointAnswer,
  FindingDetail,
  FindingRow,
  NewFindingReview,
} from "./ai-scan.entity";

type ScanOptions = AuthRepoMethodGetRequestOptions & {
  orgId: string;
  projectId: string;
};

/** AI scans of a project and their findings (preview). */
export class AiScansRepository extends BaseRepository {
  private base(options: ScanOptions): string {
    return `/org/${options.orgId}/projects/${options.projectId}/ai_scans`;
  }

  private handlers(
    options: AuthRepoMethodGetRequestOptions,
  ): AuthRepoMethodGetRequestOptions {
    return {
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    };
  }

  /** The project's scans, newest first. */
  async listScans(options: ScanOptions): Promise<AiScan[]> {
    const response = await this.getRequest<{ data: AiScan[] }>({
      url: this.buildUrl(this.base(options)),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Queues a scan; returns its id. */
  async createScan(
    options: ScanOptions & { mode: AiScanMode; endpointId: string },
  ): Promise<string> {
    const response = await this.postRequest<
      { id: string },
      { mode: string; endpoint_id: string }
    >({
      data: { mode: options.mode, endpoint_id: options.endpointId },
      url: this.buildUrl(this.base(options)),
      ...this.handlers(options),
    });
    return response.id;
  }

  /** Stops a scan; a queued one is cancelled at once. */
  async stopScan(options: ScanOptions & { scanId: string }): Promise<void> {
    await this.postRequest<unknown, Record<string, never>>({
      data: {},
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/stop`),
      ...this.handlers(options),
    });
  }

  /** The latest finished scan of the commit a new scan would read, or null. */
  async earlierRun(options: ScanOptions): Promise<AiScanEarlierRun | null> {
    const response = await this.getRequest<{ data: AiScanEarlierRun | null }>({
      url: this.buildUrl(`${this.base(options)}/earlier_run`),
      ...this.handlers(options),
    });
    return response.data;
  }

  async getScan(
    options: ScanOptions & { scanId: string },
  ): Promise<AiScanDetail> {
    const response = await this.getRequest<{ data: AiScanDetail }>({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}`),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** The scan's checkpoints, oldest first, with who answered each. */
  async listCheckpoints(
    options: ScanOptions & { scanId: string },
  ): Promise<AiScanCheckpoint[]> {
    const response = await this.getRequest<{ data: AiScanCheckpoint[] }>({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/checkpoints`),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** The scan's hypotheses so far; triage adds them slice by slice. */
  async listHypotheses(
    options: ScanOptions & { scanId: string },
  ): Promise<AiScanHypothesis[]> {
    const response = await this.getRequest<{ data: AiScanHypothesis[] }>({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/hypotheses`),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Skips a queued or running hypothesis, or takes that back before it took effect. */
  async skipHypothesis(
    options: ScanOptions & { scanId: string; key: string; skipped: boolean },
  ): Promise<void> {
    await this.putRequest<unknown, { skipped: boolean }>({
      data: { skipped: options.skipped },
      url: this.buildUrl(
        `${this.base(options)}/${options.scanId}/hypotheses/${options.key}/skip`,
      ),
      ...this.handlers(options),
    });
  }

  /** Answers a waiting checkpoint; the first answer wins and a later one gets 409. */
  async answerCheckpoint(
    options: ScanOptions & {
      scanId: string;
      checkpointId: string;
      data: CheckpointAnswer;
    },
  ): Promise<void> {
    await this.postRequest<unknown, CheckpointAnswer>({
      data: options.data,
      url: this.buildUrl(
        `${this.base(options)}/${options.scanId}/checkpoints/${options.checkpointId}/answer`,
      ),
      ...this.handlers(options),
    });
  }

  /** Every finding of the scan, with the verifier's verdict and the review state. */
  async listFindings(
    options: ScanOptions & { scanId: string },
  ): Promise<FindingRow[]> {
    const response = await this.getRequest<{
      data: { findings: FindingRow[] };
    }>({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/findings`),
      ...this.handlers(options),
    });
    return response.data.findings;
  }

  /** One finding by its key or id; a merged member answers with its root. */
  async getFinding(
    options: ScanOptions & { scanId: string; finding: string },
  ): Promise<FindingDetail> {
    const response = await this.getRequest<{ data: FindingDetail }>({
      url: this.buildUrl(
        `${this.base(options)}/${options.scanId}/findings/${options.finding}`,
      ),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Records a review of a finding. */
  async reviewFinding(
    options: ScanOptions & {
      scanId: string;
      finding: string;
      data: NewFindingReview;
    },
  ): Promise<void> {
    await this.postRequest<unknown, NewFindingReview>({
      data: options.data,
      url: this.buildUrl(
        `${this.base(options)}/${options.scanId}/findings/${options.finding}/reviews`,
      ),
      ...this.handlers(options),
    });
  }

  /** Makes a ticket of the finding, or returns the one it already has. */
  async createFindingTicket(
    options: ScanOptions & {
      scanId: string;
      finding: string;
      description: string;
    },
  ): Promise<{ created: boolean; ticket_id: string }> {
    const response = await this.postRequest<
      { data: { created: boolean; ticket_id: string } },
      { description: string }
    >({
      data: { description: options.description },
      url: this.buildUrl(
        `${this.base(options)}/${options.scanId}/findings/${options.finding}/ticket`,
      ),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** The scan's findings as a SARIF 2.1.0 file. */
  async downloadSarif(
    options: ScanOptions & { scanId: string },
  ): Promise<Blob> {
    return await this.getBlobRequest({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/sarif`),
      ...this.handlers(options),
    });
  }

  /** The scan's record and source archive (.tar.zst); ADMIN only. */
  async downloadRecord(
    options: ScanOptions & { scanId: string },
  ): Promise<Blob> {
    return await this.getBlobRequest({
      url: this.buildUrl(`${this.base(options)}/${options.scanId}/record`),
      ...this.handlers(options),
    });
  }
}
