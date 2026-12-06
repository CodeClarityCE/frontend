import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  AiScanEndpoint,
  AiScanEndpointFields,
  PreflightResult,
} from "./ai-scan-endpoint.entity";

type OrgOptions = AuthRepoMethodGetRequestOptions & { orgId: string };

/** The organization's AI scan model endpoints (preview). */
export class AiScanEndpointsRepository extends BaseRepository {
  private base(options: OrgOptions, rest = ""): string {
    return this.buildUrl(`/org/${options.orgId}/ai_scan_endpoints${rest}`);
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

  async list(options: OrgOptions): Promise<AiScanEndpoint[]> {
    const response = await this.getRequest<{ data: AiScanEndpoint[] }>({
      url: this.base(options),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Saves a new endpoint; returns its id. */
  async create(
    options: OrgOptions & { data: AiScanEndpointFields },
  ): Promise<string> {
    const response = await this.postRequest<
      { id: string },
      AiScanEndpointFields
    >({
      data: options.data,
      url: this.base(options),
      ...this.handlers(options),
    });
    return response.id;
  }

  async update(
    options: OrgOptions & {
      endpointId: string;
      data: Partial<AiScanEndpointFields>;
    },
  ): Promise<void> {
    await this.patchRequest<unknown, Partial<AiScanEndpointFields>>({
      data: options.data,
      url: this.base(options, `/${options.endpointId}`),
      ...this.handlers(options),
    });
  }

  /** Removes the endpoint; the API stops its active scans. */
  async remove(options: OrgOptions & { endpointId: string }): Promise<void> {
    await this.deleteRequest<unknown, undefined>({
      data: undefined,
      url: this.base(options, `/${options.endpointId}`),
      ...this.handlers(options),
    });
  }

  /** Checks unsaved values without saving them. */
  async verify(
    options: OrgOptions & { data: AiScanEndpointFields },
  ): Promise<PreflightResult> {
    const response = await this.postRequest<
      { data: PreflightResult },
      AiScanEndpointFields
    >({
      data: options.data,
      url: this.base(options, "/verify"),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Reruns the preflight on a saved endpoint and stores its status. */
  async test(
    options: OrgOptions & { endpointId: string },
  ): Promise<PreflightResult> {
    const response = await this.postRequest<
      { data: PreflightResult },
      undefined
    >({
      data: undefined,
      url: this.base(options, `/${options.endpointId}/test`),
      ...this.handlers(options),
    });
    return response.data;
  }
}
