<script setup lang="ts">
import { computed, useId, useTemplateRef, watch } from "vue";

import { OwlEmptyState } from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";

import HoldUpdateAction from "../components/HoldUpdateAction.vue";
import UpdateRow from "../components/UpdateRow.vue";
import UpdateSheet from "../components/UpdateSheet.vue";
import { useUpdateSelection } from "../composables/useUpdateSelection";
import { useUpdatesList } from "../composables/useUpdatesList";
import { ImpactLevel, UpdatesTab } from "../updates.entity";

// The updates list both the Updates page and the project page show.
// With a project, the API lists and rates each row on that project alone.
const props = withDefaults(
  defineProps<{
    projectId?: string;
    tab?: UpdatesTab.Eligible | UpdatesTab.TooNew;
  }>(),
  { projectId: undefined, tab: UpdatesTab.Eligible },
);
// The date the versions were fetched, null while loading or after an error.
const versionsAsOf = defineModel<string | null>("versionsAsOf");

const userStore = useUserStore();
const auth = useAuthStore();

const { rows, loading, error, fetch, ...list } = useUpdatesList(() => {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !auth.getAuthenticated) return null;
  return { orgId, tab: props.tab, projectId: props.projectId };
});
const selection = useUpdateSelection(rows, useTemplateRef("list"));
const { inline, selectedKey } = selection;
watch(
  [() => userStore.getDefaultOrg?.id, () => props.projectId, () => props.tab],
  fetch,
  { immediate: true },
);
watch(
  () => (loading.value || error.value ? null : list.versionsAsOf.value),
  (value) => (versionsAsOf.value = value),
  { immediate: true },
);

// Eligible rows go into impact sections, High first; each keeps the API's order.
const SECTIONS = [
  { level: ImpactLevel.High, heading: "High", list: "High impact updates" },
  { level: ImpactLevel.Review, heading: "Review", list: "Updates to review" },
  { level: ImpactLevel.Low, heading: "Low", list: "Low impact updates" },
] as const;
const idPrefix = useId();
// The lists to show: the impact sections that have rows, or one unheaded list of too new rows.
const sections = computed(() =>
  props.tab === UpdatesTab.TooNew
    ? [{ key: "all", heading: null, list: copy.value.list, rows: rows.value }]
    : SECTIONS.map((section) => ({
        key: section.level,
        heading: section.heading,
        list: section.list,
        rows: rows.value.filter((row) => row.impact === section.level),
      })).filter((section) => section.rows.length > 0),
);

const copy = computed(() =>
  props.tab === UpdatesTab.TooNew
    ? {
        list: "Updates too new to take",
        emptyTitle: "Nothing waiting",
        emptyDescription:
          "No dependency has newer versions that are all younger than the minimum release age.",
      }
    : {
        list: "Available updates",
        emptyTitle: "No updates to take",
        emptyDescription: props.projectId
          ? "Every dependency this project declares is on its newest eligible version."
          : "Every dependency your projects declare is on its newest eligible version.",
      },
);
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
    :title="copy.emptyTitle"
    :description="copy.emptyDescription"
  />
  <section
    v-else
    ref="list"
    :aria-label="copy.list"
    class="flex flex-col gap-6"
  >
    <section
      v-for="section in sections"
      :key="section.key"
      :aria-labelledby="
        section.heading ? `${idPrefix}-${section.key}` : undefined
      "
      class="flex flex-col gap-2"
    >
      <h2
        v-if="section.heading"
        :id="`${idPrefix}-${section.key}`"
        class="flex items-center gap-2 text-sm font-semibold text-foreground-strong"
      >
        {{ section.heading }}
        <span
          class="rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground"
          >{{ section.rows.length }}</span
        >
      </h2>
      <ul
        :aria-label="section.list"
        class="flex flex-col divide-y rounded-card border bg-card px-4"
      >
        <UpdateRow
          v-for="row in section.rows"
          :key="row.key"
          :row="row"
          :inline="inline"
          :expanded="selectedKey === row.key"
          @select="selection.toggle(row)"
        >
          <template v-if="userStore.getDefaultOrg" #actions>
            <HoldUpdateAction
              :org-id="userStore.getDefaultOrg.id"
              :row="row"
              @placed="fetch"
            />
          </template>
        </UpdateRow>
      </ul>
    </section>
  </section>
  <UpdateSheet
    :row="selection.sheetRow.value"
    @close="selection.close"
    @close-auto-focus="selection.restoreFocus"
  />
</template>
