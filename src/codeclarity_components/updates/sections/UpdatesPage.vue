<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  BrandEmphasis,
  OwlEmptyState,
  PageHeading,
} from "@/base_components/page";
import {
  ProjectRepository,
  ProjectsSortInterface,
} from "@/codeclarity_components/projects/project.repository";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shadcn/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";
import { SortDirection } from "@/utils/api/PaginatedRequestOptions";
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

// The project filter lives in the URL, so a reload or a shared link keeps it.
const project = ref(
  typeof route.query.project === "string" ? route.query.project : "",
);
watch(project, (id) => {
  void router.replace({ query: { ...route.query, project: id || undefined } });
});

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
      // The API rates each row's impact and counts on that project alone.
      projectId: project.value || undefined,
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
// A new project changes the URL, which opens the page afresh with it.
watch([() => userStore.getDefaultOrg?.id, tab], fetch, { immediate: true });

// The organization's projects by name, for the filter.
const projects = ref<{ id: string; name: string }[]>([]);
async function fetchProjects(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !auth.getAuthenticated) return;
  try {
    const response = await new ProjectRepository().getProjects({
      orgId,
      pagination: { page: 0, entries_per_page: 100 },
      search: { searchKey: "" },
      sort: {
        sortKey: ProjectsSortInterface.NAME,
        sortDirection: SortDirection.ASC,
      },
      handleBusinessErrors: true,
    });
    projects.value = response.data.map((p) => ({ id: p.id, name: p.name }));
  } catch {
    // The filter then offers only All projects.
  }
}
watch(() => userStore.getDefaultOrg?.id, fetchProjects, { immediate: true });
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
          v-else-if="rows.length === 0"
          :title="t.emptyTitle"
          :description="t.emptyDescription"
        />
        <ul
          v-else
          :aria-label="t.list"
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
