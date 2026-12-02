<script setup lang="ts">
import { Play } from "@lucide/vue";
import { onMounted, ref, useTemplateRef } from "vue";

import { OwlEmptyState } from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { errorToast, successToast } from "@/utils/toasts";

import HoldDetails from "../components/HoldDetails.vue";
import UpdateRow from "../components/UpdateRow.vue";
import UpdateSheet from "../components/UpdateSheet.vue";
import { useUpdateSelection } from "../composables/useUpdateSelection";
import { useUpdatesList } from "../composables/useUpdatesList";
import { type AvailableUpdate, rowLabel, UpdatesTab } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// The Held tab: updates an active hold keeps off the list, each with its hold and a lift action.
const props = defineProps<{ orgId: string; projectId: string }>();
const emit = defineEmits<{ lifted: [] }>();

const repository = new UpdatesRepository();
const { rows, loading, error, fetch } = useUpdatesList(() => ({
  orgId: props.orgId,
  tab: UpdatesTab.Held,
  projectId: props.projectId || undefined,
}));
const lifting = ref<string>();
const selection = useUpdateSelection(rows, useTemplateRef("list"));
const { inline, selectedKey } = selection;
onMounted(fetch);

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
    emit("lifted");
    await fetch();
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
    <Button variant="outline" class="w-fit" @click="fetch">Try again</Button>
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
    description="Hold an update from the Eligible tab when it cannot be taken yet."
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
    @close="selection.close"
    @close-auto-focus="selection.restoreFocus"
  />
</template>
