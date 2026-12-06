import { computed, onScopeDispose, reactive, watch } from "vue";
import { useRoute } from "vue-router";

import { pageTitle } from "./page-title";

// Scans waiting for the user, per open page part that counts them.
const counts = reactive(new Map<symbol, number>());
const total = computed(() => [...counts.values()].reduce((a, b) => a + b, 0));

/** The tab title with a "(n) Waiting:" prefix while scans wait for the user. */
export function withWaiting(title: string): string {
  return total.value > 0 ? `(${total.value}) Waiting: ${title}` : title;
}

/** Counts scans waiting for the user into the tab title while the calling component lives. */
export function useWaitingTitle(count: () => number): void {
  const route = useRoute();
  const key = Symbol("waiting");
  const apply = (): void => {
    document.title = withWaiting(pageTitle(route));
  };
  watch(
    count,
    (n) => {
      counts.set(key, n);
      apply();
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    counts.delete(key);
    apply();
  });
}
