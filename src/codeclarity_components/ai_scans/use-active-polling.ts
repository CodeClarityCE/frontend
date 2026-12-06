import { onScopeDispose, watch } from "vue";

/** How often the Live tab and the AI scans section refresh an active scan. */
const ACTIVE_POLL_MS = 5_000;

/** Calls `load` every 5 seconds while `active()` is true; stops with the component. */
export function useActivePolling(
  load: () => Promise<void>,
  active: () => boolean,
  intervalMs = ACTIVE_POLL_MS,
): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  function schedule(): void {
    if (stopped || timer !== undefined || !active()) return;
    timer = setTimeout(() => void tick(), intervalMs);
  }
  async function tick(): Promise<void> {
    try {
      await load();
    } catch {
      // A failed refresh is retried on the next tick.
    } finally {
      timer = undefined;
      schedule();
    }
  }

  watch(active, schedule, { immediate: true });
  onScopeDispose(() => {
    stopped = true;
    clearTimeout(timer);
  });
}
