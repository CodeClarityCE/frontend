<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { computed, onUnmounted, ref, watch } from "vue";

import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shadcn/ui/collapsible";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { formatShortDate } from "@/utils/dateUtils";

import HoldUpdateAction from "../components/HoldUpdateAction.vue";
import UpdateRow from "../components/UpdateRow.vue";
import { useUpdatesList } from "../composables/useUpdatesList";
import { type AvailableUpdate, UpdatesTab } from "../updates.entity";

// The muted line under the updates list that expands into the updates still too new to take.
const props = defineProps<{
  orgId: string;
  projectId?: string;
  count: number;
  eligibleOn: string | null;
  /** Selection shared with the list above, so its rows open the same sheet */
  inline: boolean;
  selectedKey: string | null;
  /** A key from the URL that no eligible row has; the line expands if it is one of these rows */
  linkedKey: string | null;
}>();
const emit = defineEmits<{
  placed: [];
  select: [row: AvailableUpdate];
  /** Closes the open row, which collapsing the line hides */
  deselect: [];
  "update:rows": [rows: AvailableUpdate[]];
}>();

const open = ref(false);
const { rows, loading, error, fetch } = useUpdatesList(() => ({
  orgId: props.orgId,
  tab: UpdatesTab.TooNew,
  projectId: props.projectId,
}));

// Hands the shown rows to the list so the sheet can show and move through them.
watch([rows, open], ([value, isOpen]) =>
  emit("update:rows", isOpen ? value : []),
);
onUnmounted(() => emit("update:rows", []));

// The list loads on the first expand, or to look for a linked key.
let loaded = false;
async function load(): Promise<void> {
  if (loaded) return;
  loaded = true;
  await fetch();
}

function toggle(value: boolean): void {
  open.value = value;
  if (value) void load();
  else if (rows.value.some((row) => row.key === props.selectedKey)) {
    emit("deselect");
  }
}

// A linked too new update expands the line, so its row opens.
watch(
  () => props.linkedKey,
  async (key) => {
    if (!key || open.value) return;
    await load();
    if (key === props.linkedKey && rows.value.some((row) => row.key === key)) {
      open.value = true;
    }
  },
  { immediate: true },
);

// A hold takes the row off this list and changes the count.
function placed(): void {
  void fetch();
  emit("placed");
}

const label = computed(() => {
  const date = formatShortDate(props.eligibleOn, { year: false });
  return props.count === 1
    ? `1 more update becomes eligible by ${date}`
    : `${props.count} more updates become eligible by ${date}`;
});
</script>

<template>
  <Collapsible :open="open" class="flex flex-col gap-3" @update:open="toggle">
    <CollapsibleTrigger as-child>
      <Button
        variant="ghost"
        size="sm"
        class="w-fit gap-1 px-2 text-muted-foreground"
      >
        {{ label }}
        <ChevronDown
          aria-hidden="true"
          class="size-4 transition-transform"
          :class="{ 'rotate-180': open }"
        />
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
        <AlertDescription
          >The updates too new to take could not be loaded.</AlertDescription
        >
        <Button variant="outline" class="w-fit" @click="fetch"
          >Try again</Button
        >
      </Alert>
      <div
        v-else-if="loading"
        aria-busy="true"
        aria-label="Loading updates too new to take"
        class="flex flex-col gap-3"
      >
        <Skeleton v-for="i in 2" :key="i" class="h-20 w-full" />
      </div>
      <p v-else-if="rows.length === 0" class="text-sm text-muted-foreground">
        Every update is now eligible or held.
      </p>
      <ul
        v-else
        aria-label="Updates too new to take"
        class="flex flex-col divide-y rounded-card border bg-card px-4"
      >
        <UpdateRow
          v-for="row in rows"
          :key="row.key"
          :row="row"
          :inline="inline"
          :expanded="selectedKey === row.key"
          @select="emit('select', row)"
        >
          <template #actions>
            <HoldUpdateAction :org-id="orgId" :row="row" @placed="placed" />
          </template>
        </UpdateRow>
      </ul>
    </CollapsibleContent>
  </Collapsible>
</template>
