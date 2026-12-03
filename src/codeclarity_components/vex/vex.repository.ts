import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type { VexFormat } from "./vex";

/** VEX documents the API builds for a project. */
export class VexRepository extends BaseRepository {
  /** The VEX document of the project's current analysis, or of `analysisId`. */
  async downloadVex(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      projectId: string;
      analysisId?: string;
      format: VexFormat;
    },
  ): Promise<Blob> {
    return await this.getBlobRequest({
      queryParams: {
        format: options.format,
        ...(options.analysisId ? { analysis_id: options.analysisId } : {}),
      },
      url: this.buildUrl(
        `/org/${options.orgId}/projects/${options.projectId}/vex`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }
}
