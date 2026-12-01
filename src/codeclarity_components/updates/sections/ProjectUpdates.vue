<script setup lang="ts">
import { ref, watch } from "vue";

import { OwlEmptyState } from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";

import HoldUpdateAction from "../components/HoldUpdateAction.vue";
import UpdateRow from "../components/UpdateRow.vue";
import { type AvailableUpdate, UpdatesTab } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// One project's eligible updates; the API rates each row on that project alone.
const props = defineProps<{ projectId: string }>();

const userStore = useUserStore();
const auth = useAuthStore();
const repository = new UpdatesRepository();

const rows = ref<AvailableUpdate[]>([]);
const loading = ref(true);
const error = ref(false);

async function fetch(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !auth.getAuthenticated) return;
  const requested = props.projectId;
  loading.value = true;
  error.value = false;
  try {
    const list = await repository.getUpdates({
      orgId,
      tab: UpdatesTab.Eligible,
      projectId: requested,
      handleBusinessErrors: true,
    });
    if (requested === props.projectId) rows.value = list.rows;
  } catch {
    if (requested === props.projectId) error.value = true;
  } finally {
    if (requested === props.projectId) loading.value = false;
  }
}
watch([() => userStore.getDefaultOrg?.id, () => props.projectId], fetch, {
  immediate: true,
});
</script>

<template>
  <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
    <AlertDescription
      >The available updates could not be loaded.</AlertDescription
    >
    <Button variant="outline" class="w-fit" @click="fetch">Try again</Button>
  </Alert>
  <div
    v-else-if="loading"
    aria-busy="true"
    aria-label="Loading updates"
    class="flex flex-col gap-3"
  >
    <Skeleton v-for="i in 3" :key="i" class="h-20 w-full" />
  </div>
  <OwlEmptyState
    v-else-if="rows.length === 0"
    title="No updates to take"
    description="Every dependency this project declares is on its newest eligible version."
  />
  <ul
    v-else
    aria-label="Available updates"
    class="flex flex-col divide-y rounded-card border bg-card px-4"
  >
    <UpdateRow v-for="row in rows" :key="row.key" :row="row">
      <template v-if="userStore.getDefaultOrg" #actions>
        <HoldUpdateAction
          :org-id="userStore.getDefaultOrg.id"
          :row="row"
          @placed="fetch"
        />
      </template>
    </UpdateRow>
  </ul>
</template>
