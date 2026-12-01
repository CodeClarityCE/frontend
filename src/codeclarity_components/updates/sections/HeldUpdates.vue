<script setup lang="ts">
import { Play } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import { OwlEmptyState } from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { errorToast, successToast } from "@/utils/toasts";

import HoldDetails from "../components/HoldDetails.vue";
import UpdateRow from "../components/UpdateRow.vue";
import { type AvailableUpdate, UpdatesTab } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// The Held tab: updates an active hold keeps off the list, each with its hold and a lift action.
const props = defineProps<{ orgId: string; projectId: string }>();
const emit = defineEmits<{ lifted: [] }>();

const repository = new UpdatesRepository();
const rows = ref<AvailableUpdate[]>([]);
const loading = ref(true);
const error = ref(false);
const lifting = ref<string>();

async function fetch(): Promise<void> {
  loading.value = true;
  error.value = false;
  try {
    const list = await repository.getUpdates({
      orgId: props.orgId,
      tab: UpdatesTab.Held,
      handleBusinessErrors: true,
    });
    rows.value = list.rows;
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(fetch);

// The rows of the chosen project, showing only that project's commands.
const shown = computed<AvailableUpdate[]>(() => {
  if (!props.projectId) return rows.value;
  return rows.value.flatMap((row) => {
    const own = row.projects.filter((p) => p.project_id === props.projectId);
    return own.length > 0
      ? [{ ...row, projects: own, project_count: own.length }]
      : [];
  });
});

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
    successToast(`The hold on ${hold.package} ${hold.held_version} is lifted`);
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
    v-else-if="shown.length === 0"
    title="No held updates"
    description="Hold an update from the Eligible tab when it cannot be taken yet."
  />
  <ul
    v-else
    aria-label="Held updates"
    class="flex flex-col divide-y rounded-card border bg-card px-4"
  >
    <UpdateRow v-for="row in shown" :key="row.key" :row="row">
      <template #actions>
        <Button
          variant="outline"
          size="sm"
          :disabled="lifting === row.hold!.id"
          :aria-label="`Lift hold on ${row.members[0]!.package} ${row.members[0]!.target_version}`"
          @click="lift(row)"
        >
          <Play aria-hidden="true" />
          Lift hold
        </Button>
      </template>
      <HoldDetails :hold="row.hold!" />
    </UpdateRow>
  </ul>
</template>
