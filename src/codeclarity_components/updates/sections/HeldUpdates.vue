<script setup lang="ts">
import { Play } from "@lucide/vue";
import { ref, toRef, useTemplateRef } from "vue";

import { OwlEmptyState } from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { errorToast, successToast } from "@/utils/toasts";

import HoldDetails from "../components/HoldDetails.vue";
import UpdateRow from "../components/UpdateRow.vue";
import UpdateSheet from "../components/UpdateSheet.vue";
import { useUpdateSelection } from "../composables/useUpdateSelection";
import { type AvailableUpdate, rowLabel } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// The held view: updates an active hold keeps off the list, each with its hold and a lift action.
// The page loads the rows, since it also counts them; `fetch` asks it to load them again.
const props = defineProps<{
  orgId: string;
  rows: AvailableUpdate[];
  loading: boolean;
  error: boolean;
}>();
const emit = defineEmits<{ fetch: [] }>();

const repository = new UpdatesRepository();
const lifting = ref<string>();
const selection = useUpdateSelection(
  toRef(props, "rows"),
  useTemplateRef("list"),
);
const { inline, selectedKey } = selection;

async function lift(row: AvailableUpdate): Promise<void> {
  const hold = row.hold!;
  lifting.value = hold.id;
  try {
    await repository.liftHold({
      orgId: props.orgId,
      holdId: hold.id,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    const held =
      hold.update_group_name ?? `${hold.package} ${hold.held_version}`;
    successToast(`The hold on ${held} is lifted`);
    emit("fetch");
  } catch {
    errorToast("The hold could not be lifted");
  } finally {
    lifting.value = undefined;
  }
}
</script>

<template>
  <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
    <AlertDescription>The held updates could not be loaded.</AlertDescription>
    <Button variant="outline" class="w-fit" @click="emit('fetch')"
      >Try again</Button
    >
  </Alert>
  <div
    v-else-if="loading"
    aria-busy="true"
    aria-label="Loading held updates"
    class="flex flex-col gap-3"
  >
    <Skeleton v-for="i in 2" :key="i" class="h-20 w-full" />
  </div>
  <OwlEmptyState
    v-else-if="rows.length === 0"
    title="No held updates"
    description="Hold an update from the updates list when it cannot be taken yet."
  />
  <ul
    v-else
    ref="list"
    aria-label="Held updates"
    class="flex flex-col divide-y rounded-card border bg-card px-4"
  >
    <UpdateRow
      v-for="row in rows"
      :key="row.key"
      :row="row"
      :inline="inline"
      :expanded="selectedKey === row.key"
      @select="selection.toggle(row)"
    >
      <template #actions>
        <Button
          variant="outline"
          size="sm"
          :disabled="lifting === row.hold!.id"
          :aria-label="`Lift hold on ${rowLabel(row)}`"
          @click="lift(row)"
        >
          <Play aria-hidden="true" />
          Lift hold
        </Button>
      </template>
      <HoldDetails :hold="row.hold!" />
    </UpdateRow>
  </ul>
  <UpdateSheet
    :row="selection.sheetRow.value"
    :previous="selection.previous.value"
    :next="selection.next.value"
    @close="selection.close"
    @move="selection.show"
    @close-auto-focus="selection.restoreFocus"
  />
</template>
