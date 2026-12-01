<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  BrandEmphasis,
  OwlEmptyState,
  PageHeading,
} from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shadcn/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";
import { formatShortDate } from "@/utils/dateUtils";

import HoldUpdateAction from "../components/HoldUpdateAction.vue";
import UpdateRow from "../components/UpdateRow.vue";
import { type AvailableUpdate, UpdatesTab } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

import HeldUpdates from "./HeldUpdates.vue";

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const auth = useAuthStore();
const repository = new UpdatesRepository();

// Each list tab with its empty state; the Held tab lists its own rows.
const TABS = [
  {
    value: UpdatesTab.Eligible,
    label: "Eligible",
    list: "Available updates",
    emptyTitle: "No updates to take",
    emptyDescription:
      "Every dependency your projects declare is on its newest eligible version.",
  },
  {
    value: UpdatesTab.TooNew,
    label: "Too new",
    list: "Updates too new to take",
    emptyTitle: "Nothing waiting",
    emptyDescription:
      "No dependency has newer versions that are all younger than the minimum release age.",
  },
];
const tab = ref<UpdatesTab>(UpdatesTab.Eligible);

const rows = ref<AvailableUpdate[]>([]);
const versionsAsOf = ref<string | null>(null);
const loading = ref(true);
const error = ref(false);

async function fetch(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !auth.getAuthenticated) return;
  const requested = tab.value;
  if (requested === UpdatesTab.Held) return;
  loading.value = true;
  error.value = false;
  try {
    const list = await repository.getUpdates({
      orgId,
      tab: requested,
      handleBusinessErrors: true,
    });
    // A tab switched during the request gets its own response.
    if (requested === tab.value) {
      rows.value = list.rows;
      versionsAsOf.value = list.versions_as_of;
    }
  } catch {
    if (requested === tab.value) error.value = true;
  } finally {
    if (requested === tab.value) loading.value = false;
  }
}
watch([() => userStore.getDefaultOrg?.id, tab], fetch, { immediate: true });

// The project filter lives in the URL, so a reload or a shared link keeps it.
const project = ref(
  typeof route.query.project === "string" ? route.query.project : "",
);
watch(project, (id) => {
  void router.replace({ query: { ...route.query, project: id || undefined } });
});

// Every project with an update, by name, for the filter.
const projects = computed(() => {
  const names = new Map<string, string>();
  for (const row of rows.value) {
    for (const p of row.projects) names.set(p.project_id, p.project_name);
  }
  return [...names.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

// The rows of the chosen project, showing only that project's commands.
const shown = computed<AvailableUpdate[]>(() => {
  if (!project.value) return rows.value;
  return rows.value.flatMap((row) => {
    const own = row.projects.filter((p) => p.project_id === project.value);
    return own.length > 0
      ? [{ ...row, projects: own, project_count: own.length }]
      : [];
  });
});
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeading
      description="Newer versions of the dependencies your projects declare, once they are old enough to take."
    >
      <BrandEmphasis>Updates</BrandEmphasis>
    </PageHeading>
    <p
      v-if="versionsAsOf && !loading && !error"
      class="-mt-4 text-sm text-muted-foreground"
    >
      Versions as of {{ formatShortDate(versionsAsOf) }}
    </p>

    <Tabs v-model="tab" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <TabsList aria-label="Update lists">
          <TabsTrigger v-for="t in TABS" :key="t.value" :value="t.value">{{
            t.label
          }}</TabsTrigger>
          <TabsTrigger :value="UpdatesTab.Held">Held</TabsTrigger>
        </TabsList>
        <NativeSelect
          v-model="project"
          aria-label="Project"
          class="h-8 text-sm"
        >
          <NativeSelectOption value="">All projects</NativeSelectOption>
          <NativeSelectOption v-for="p in projects" :key="p.id" :value="p.id">
            {{ p.name }}
          </NativeSelectOption>
        </NativeSelect>
      </div>

      <TabsContent v-for="t in TABS" :key="t.value" :value="t.value">
        <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
          <AlertDescription
            >The available updates could not be loaded.</AlertDescription
          >
          <Button variant="outline" class="w-fit" @click="fetch"
            >Try again</Button
          >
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
          v-else-if="shown.length === 0"
          :title="t.emptyTitle"
          :description="t.emptyDescription"
        />
        <ul
          v-else
          :aria-label="t.list"
          class="flex flex-col divide-y rounded-card border bg-card px-4"
        >
          <UpdateRow v-for="row in shown" :key="row.key" :row="row">
            <template v-if="userStore.getDefaultOrg" #actions>
              <HoldUpdateAction
                :org-id="userStore.getDefaultOrg.id"
                :row="row"
                @placed="fetch"
              />
            </template>
          </UpdateRow>
        </ul>
      </TabsContent>

      <TabsContent v-if="userStore.getDefaultOrg" :value="UpdatesTab.Held">
        <HeldUpdates
          :org-id="userStore.getDefaultOrg.id"
          :project-id="project"
          @lifted="fetch"
        />
      </TabsContent>
    </Tabs>
  </div>
</template>
