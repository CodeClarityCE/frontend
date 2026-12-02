import { type Ref, ref } from "vue";

import type { AvailableUpdate } from "../updates.entity";
import {
  type GetUpdatesOptions,
  UpdatesRepository,
} from "../updates.repository";

type UpdatesQuery = Omit<GetUpdatesOptions, "handleBusinessErrors">;

/** A list of available updates, with the state of its latest request. */
export interface UpdatesList {
  rows: Ref<AvailableUpdate[]>;
  versionsAsOf: Ref<string | null>;
  /** How many updates are too new to take, for the same filter */
  tooNewCount: Ref<number>;
  /** The earliest date a too new update becomes eligible */
  tooNewEligibleOn: Ref<string | null>;
  loading: Ref<boolean>;
  error: Ref<boolean>;
  /** Requests the list again; never throws */
  fetch: () => Promise<void>;
}

/**
 * Loads the updates `query` describes on each `fetch`; a null query skips the request.
 * Only the latest fetch updates the state, so a stale response never overwrites a newer one.
 */
export function useUpdatesList(query: () => UpdatesQuery | null): UpdatesList {
  const repository = new UpdatesRepository();
  const rows = ref<AvailableUpdate[]>([]);
  const versionsAsOf = ref<string | null>(null);
  const tooNewCount = ref(0);
  const tooNewEligibleOn = ref<string | null>(null);
  const loading = ref(true);
  const error = ref(false);
  let latest = 0;

  async function fetch(): Promise<void> {
    const request = ++latest;
    const options = query();
    if (!options) return;
    loading.value = true;
    error.value = false;
    try {
      const list = await repository.getUpdates({
        ...options,
        handleBusinessErrors: true,
      });
      if (request === latest) {
        rows.value = list.rows;
        versionsAsOf.value = list.versions_as_of;
        tooNewCount.value = list.too_new_count ?? 0;
        tooNewEligibleOn.value = list.too_new_eligible_on ?? null;
      }
    } catch {
      if (request === latest) error.value = true;
    } finally {
      if (request === latest) loading.value = false;
    }
  }

  return {
    rows,
    versionsAsOf,
    tooNewCount,
    tooNewEligibleOn,
    loading,
    error,
    fetch,
  };
}
