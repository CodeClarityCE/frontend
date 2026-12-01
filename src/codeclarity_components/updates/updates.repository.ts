import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  AvailableUpdatesList,
  NewUpdateHold,
  UpdatesTab,
} from "./updates.entity";

export interface GetUpdatesOptions extends AuthRepoMethodGetRequestOptions {
  orgId: string;
  tab?: UpdatesTab;
  /** Only this project's updates */
  projectId?: string;
  /** How many rows, first ones first; all when absent */
  limit?: number;
}

export class UpdatesRepository extends BaseRepository {
  /** The organization's available updates, newest eligibility first. */
  async getUpdates(options: GetUpdatesOptions): Promise<AvailableUpdatesList> {
    const response = await this.getRequest<{ data: AvailableUpdatesList }>({
      queryParams: {
        ...(options.tab ? { tab: options.tab } : {}),
        ...(options.projectId ? { project_id: options.projectId } : {}),
        ...(options.limit ? { limit: options.limit } : {}),
      },
      url: this.buildUrl(`/org/${options.orgId}/updates`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.data;
  }

  /** Places a hold; returns its id. */
  async placeHold(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      data: NewUpdateHold;
    },
  ): Promise<string> {
    const response = await this.postRequest<{ id: string }, NewUpdateHold>({
      data: options.data,
      url: this.buildUrl(`/org/${options.orgId}/updates/holds`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.id;
  }

  /** Lifts a hold, which deletes it. */
  async liftHold(
    options: AuthRepoMethodGetRequestOptions & {
      orgId: string;
      holdId: string;
    },
  ): Promise<void> {
    await this.deleteRequest<unknown, Record<string, never>>({
      data: {},
      url: this.buildUrl(
        `/org/${options.orgId}/updates/holds/${options.holdId}`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }
}
