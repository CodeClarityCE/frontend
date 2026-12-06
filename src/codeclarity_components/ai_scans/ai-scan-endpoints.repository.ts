import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  AiScanConsentText,
  AiScanEndpoint,
  AiScanEndpointFields,
  AnthropicPrices,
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

  /** The release-shipped Anthropic prices for known models (ADMIN). */
  async anthropicPrices(options: OrgOptions): Promise<AnthropicPrices> {
    const response = await this.getRequest<{ data: AnthropicPrices }>({
      url: this.base(options, "/anthropic_prices"),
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

  /** The consent screen's text for the model and base URL on the form (ADMIN). */
  async consentText(
    options: OrgOptions & { model: string; baseUrl: string },
  ): Promise<AiScanConsentText> {
    const query = new URLSearchParams({
      model: options.model,
      base_url: options.baseUrl,
    });
    const response = await this.getRequest<{ data: AiScanConsentText }>({
      url: this.base(options, `/consent_text?${query.toString()}`),
      ...this.handlers(options),
    });
    return response.data;
  }

  /** Consents to the hosted endpoint as it is: renews consent or re-enables it. */
  async giveConsent(
    options: OrgOptions & { endpointId: string; textVersion: number },
  ): Promise<void> {
    await this.postRequest<
      { id: string },
      { authorized: boolean; text_version: number }
    >({
      data: { authorized: true, text_version: options.textVersion },
      url: this.base(options, `/${options.endpointId}/consent`),
      ...this.handlers(options),
    });
  }

  /** Withdraws consent: the endpoint is disabled and its active scans stop. */
  async withdrawConsent(
    options: OrgOptions & { endpointId: string },
  ): Promise<void> {
    await this.deleteRequest<unknown, undefined>({
      data: undefined,
      url: this.base(options, `/${options.endpointId}/consent`),
      ...this.handlers(options),
    });
  }
}
