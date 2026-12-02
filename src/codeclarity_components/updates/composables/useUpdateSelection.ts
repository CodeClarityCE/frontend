import { useMediaQuery } from "@vueuse/core";
import {
  computed,
  type ComputedRef,
  nextTick,
  type Ref,
  watch,
  type WritableComputedRef,
} from "vue";
import { useRoute, useRouter } from "vue-router";

import type { AvailableUpdate } from "../updates.entity";

/** Which row of a list is open: in the side sheet, or expanded inline on a phone. */
export interface UpdateSelection {
  /** True on a phone, where rows expand inline instead of opening the sheet */
  inline: Ref<boolean>;
  /** Key of the open row, kept in the URL as `update=`; null when none is */
  selectedKey: WritableComputedRef<string | null>;
  /** The row the side sheet shows; always null inline */
  sheetRow: ComputedRef<AvailableUpdate | null>;
  /** The rows before and after the open one in list order, null at either end */
  previous: ComputedRef<AvailableUpdate | null>;
  next: ComputedRef<AvailableUpdate | null>;
  /** Opens a row, or closes it when it is already open */
  toggle: (row: AvailableUpdate) => void;
  /** Opens a row in place of the open one */
  show: (row: AvailableUpdate) => void;
  close: () => void;
  /** Sends focus back to the row the sheet showed once it closes */
  restoreFocus: (event: Event) => void;
}

// Below the md breakpoint, as the sidebar counts a phone.
const PHONE_QUERY = "(max-width: 767px)";

/**
 * `rows` are in list order, for next and previous.
 * `list` holds the rows, so focus finds the right one when two lists share a row.
 */
export function useUpdateSelection(
  rows: Readonly<Ref<AvailableUpdate[]>>,
  list: Readonly<Ref<HTMLElement | null>>,
): UpdateSelection {
  const route = useRoute();
  const router = useRouter();
  const inline = useMediaQuery(PHONE_QUERY);

  // The URL holds the open row, so a reload or a shared link opens it again.
  const selectedKey = computed<string | null>({
    get: () =>
      typeof route.query.update === "string" ? route.query.update : null,
    set: (key) => {
      void router.replace({
        query: { ...route.query, update: key ?? undefined },
      });
    },
  });
  // The row to focus when the sheet closes.
  let lastKey: string | null = null;
  watch(
    selectedKey,
    (key) => {
      if (key) lastKey = key;
    },
    { immediate: true },
  );

  // An unknown key matches no row, so it opens nothing.
  const index = computed(() =>
    rows.value.findIndex((row) => row.key === selectedKey.value),
  );
  const selected = computed(() => rows.value[index.value] ?? null);
  const sheetRow = computed(() => (inline.value ? null : selected.value));
  const previous = computed(() =>
    index.value > 0 ? rows.value[index.value - 1]! : null,
  );
  const next = computed(() =>
    index.value >= 0 ? (rows.value[index.value + 1] ?? null) : null,
  );

  function toggle(row: AvailableUpdate): void {
    selectedKey.value = selectedKey.value === row.key ? null : row.key;
  }

  function show(row: AvailableUpdate): void {
    selectedKey.value = row.key;
  }

  function close(): void {
    selectedKey.value = null;
  }

  function restoreFocus(event: Event): void {
    if (!lastKey) return;
    event.preventDefault();
    const key = lastKey;
    void nextTick(() => {
      list.value
        ?.querySelector<HTMLElement>(`[data-update-row="${CSS.escape(key)}"]`)
        ?.focus();
    });
  }

  return {
    inline,
    selectedKey,
    sheetRow,
    previous,
    next,
    toggle,
    show,
    close,
    restoreFocus,
  };
}
