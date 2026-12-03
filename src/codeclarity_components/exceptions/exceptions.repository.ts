import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  ExceptionEdit,
  ExceptionFilters,
  ExceptionList,
  NewException,
} from "./exception.entity";

/** The organization's vulnerability exceptions. */
export class ExceptionsRepository extends BaseRepository {
  /** Records an exception; returns its id. */
  async createException(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      data: NewException;
    },
  ): Promise<string> {
    const response = await this.postRequest<{ id: string }, NewException>({
      data: options.data,
      url: this.buildUrl(`/org/${options.orgId}/exceptions`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.id;
  }

  /** One page of the exceptions the filters keep, newest first. */
  async listExceptions(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      page: number;
      entriesPerPage: number;
      filters: ExceptionFilters;
    },
  ): Promise<ExceptionList> {
    return await this.getRequest<ExceptionList>({
      queryParams: {
        page: options.page,
        entries_per_page: options.entriesPerPage,
        ...options.filters,
      },
      url: this.buildUrl(`/org/${options.orgId}/exceptions`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }

  /** Changes an exception's statement, link and expiry. */
  async editException(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      exceptionId: string;
      data: ExceptionEdit;
    },
  ): Promise<void> {
    await this.patchRequest<unknown, ExceptionEdit>({
      data: options.data,
      url: this.buildUrl(
        `/org/${options.orgId}/exceptions/${options.exceptionId}`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }

  /** Ends an exception now. */
  async revokeException(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      exceptionId: string;
    },
  ): Promise<void> {
    await this.postRequest<unknown, Record<string, never>>({
      data: {},
      url: this.buildUrl(
        `/org/${options.orgId}/exceptions/${options.exceptionId}/revoke`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }
}
