import {
  type AuthRepoMethodGetRequestOptions,
  BaseRepository,
} from "@/utils/api/BaseRepository";

import type {
  AvailableUpdatesList,
  NewUpdateHold,
  UpdateGroup,
  UpdateGroupBody,
  UpdateGroupSuggestion,
  UpdatesTab,
} from "./updates.entity";

type OrgRequest = AuthRepoMethodGetRequestOptions & { orgId: string };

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

  /** The organization's update groups, oldest first; admins only. */
  async getGroups(options: OrgRequest): Promise<UpdateGroup[]> {
    const response = await this.getRequest<{ data: UpdateGroup[] }>({
      url: this.buildUrl(`/org/${options.orgId}/updates/groups`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.data;
  }

  /** Creates a group; returns its id. */
  async createGroup(
    options: OrgRequest & { data: UpdateGroupBody },
  ): Promise<string> {
    const response = await this.postRequest<{ id: string }, UpdateGroupBody>({
      data: options.data,
      url: this.buildUrl(`/org/${options.orgId}/updates/groups`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.id;
  }

  /** Saves a group's name and patterns. */
  async updateGroup(
    options: OrgRequest & { groupId: string; data: UpdateGroupBody },
  ): Promise<void> {
    await this.patchRequest<unknown, UpdateGroupBody>({
      data: options.data,
      url: this.buildUrl(
        `/org/${options.orgId}/updates/groups/${options.groupId}`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }

  /** Deletes a group and its holds. */
  async deleteGroup(options: OrgRequest & { groupId: string }): Promise<void> {
    await this.deleteRequest<unknown, Record<string, never>>({
      data: {},
      url: this.buildUrl(
        `/org/${options.orgId}/updates/groups/${options.groupId}`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }

  /** Suggested groups from shared npm scopes and source repositories; admins only. */
  async getGroupSuggestions(
    options: OrgRequest,
  ): Promise<UpdateGroupSuggestion[]> {
    const response = await this.getRequest<{ data: UpdateGroupSuggestion[] }>({
      url: this.buildUrl(`/org/${options.orgId}/updates/groups/suggestions`),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
    return response.data;
  }

  /** Stops suggesting a group to the organization. */
  async dismissGroupSuggestion(
    options: OrgRequest & { key: string },
  ): Promise<void> {
    await this.postRequest<unknown, { key: string }>({
      data: { key: options.key },
      url: this.buildUrl(
        `/org/${options.orgId}/updates/groups/suggestions/dismissals`,
      ),
      handleBusinessErrors: options.handleBusinessErrors,
      handleHTTPErrors: options.handleHTTPErrors,
      handleOtherErrors: options.handleOtherErrors,
    });
  }
}
