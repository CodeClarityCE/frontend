import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type { NewException } from "./exception.entity";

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
}
