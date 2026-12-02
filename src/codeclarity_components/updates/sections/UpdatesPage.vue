<script setup lang="ts">
import { ArrowLeft } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { BrandEmphasis, PageHeading } from "@/base_components/page";
import {
  ProjectRepository,
  ProjectsSortInterface,
} from "@/codeclarity_components/projects/project.repository";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shadcn/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";
import { SortDirection } from "@/utils/api/PaginatedRequestOptions";
import { formatShortDate } from "@/utils/dateUtils";

import { useUpdatesList } from "../composables/useUpdatesList";
import { UpdatesTab } from "../updates.entity";

import HeldUpdates from "./HeldUpdates.vue";
import UpdatesList from "./UpdatesList.vue";

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const auth = useAuthStore();

// The list tabs; held updates have their own view.
const TABS = [
  { value: UpdatesTab.Eligible, label: "Eligible" },
  { value: UpdatesTab.TooNew, label: "Too new" },
] as const;
const tab = ref<UpdatesTab>(UpdatesTab.Eligible);

// The project filter lives in the URL, so a reload or a shared link keeps it.
const project = ref(
  typeof route.query.project === "string" ? route.query.project : "",
);
watch(project, (id) => {
  void router.replace({ query: { ...route.query, project: id || undefined } });
});

// A new project changes the URL, which opens the page afresh, so the list keeps this one.
const listProject = project.value || undefined;
// The open list's versions date.
const versionsAsOf = ref<string | null>(null);

// `view=held` shows the held updates instead of the list, so a hold's issue can link to them.
const heldView = computed(() => route.query.view === "held");
const heldTo = computed(() => ({ query: { ...route.query, view: "held" } }));
const listTo = computed(() => ({ query: { ...route.query, view: undefined } }));
// The held updates, loaded on both views for the link's count.
const held = useUpdatesList(() => {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !auth.getAuthenticated) return null;
  return { orgId, tab: UpdatesTab.Held, projectId: listProject };
});
const heldLabel = computed(() =>
  held.loading.value || held.error.value
    ? "Held"
    : `Held (${held.rows.value.length})`,
);
watch(() => userStore.getDefaultOrg?.id, held.fetch, { immediate: true });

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

const linkClass =
  "inline-flex w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeading
      description="Newer versions of the dependencies your projects declare, once they are old enough to take."
    >
      Dependency <BrandEmphasis>updates</BrandEmphasis>
    </PageHeading>
    <p
      v-if="versionsAsOf && !heldView"
      class="-mt-4 text-sm text-muted-foreground"
    >
      Versions as of {{ formatShortDate(versionsAsOf) }}
    </p>

    <Tabs v-model="tab" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <RouterLink v-if="heldView" :to="listTo" :class="linkClass">
          <ArrowLeft aria-hidden="true" class="size-4" />
          Back to updates
        </RouterLink>
        <TabsList v-else aria-label="Update lists">
          <TabsTrigger v-for="t in TABS" :key="t.value" :value="t.value">{{
            t.label
          }}</TabsTrigger>
        </TabsList>
        <div class="flex flex-wrap items-center gap-3">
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
          <RouterLink v-if="!heldView" :to="heldTo" :class="linkClass">{{
            heldLabel
          }}</RouterLink>
        </div>
      </div>

      <template v-if="heldView">
        <HeldUpdates
          v-if="userStore.getDefaultOrg"
          :org-id="userStore.getDefaultOrg.id"
          :rows="held.rows.value"
          :loading="held.loading.value"
          :error="held.error.value"
          @fetch="held.fetch"
        />
      </template>
      <template v-else>
        <TabsContent v-for="t in TABS" :key="t.value" :value="t.value">
          <UpdatesList
            v-model:versions-as-of="versionsAsOf"
            :tab="t.value"
            :project-id="listProject"
          />
        </TabsContent>
      </template>
    </Tabs>
  </div>
</template>
