<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from "vue";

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
import {
  type AvailableUpdate,
  ImpactLevel,
  UpdatesTab,
} from "../updates.entity";

import TooNewUpdates from "./TooNewUpdates.vue";

// The updates list both the Updates page and the project page show.
// With a project, the API lists and rates each row on that project alone.
const props = defineProps<{ projectId?: string }>();
// The date the versions were fetched, null while loading or after an error.
const versionsAsOf = defineModel<string | null>("versionsAsOf");
// A hold was placed from the list, so counts of held updates change.
const emit = defineEmits<{ placed: [] }>();

const userStore = useUserStore();
const auth = useAuthStore();

const { rows, loading, error, fetch, tooNewCount, tooNewEligibleOn, ...list } =
  useUpdatesList(() => {
    const orgId = userStore.getDefaultOrg?.id;
    if (!orgId || !auth.getAuthenticated) return null;
    return { orgId, tab: UpdatesTab.Eligible, projectId: props.projectId };
  });
watch([() => userStore.getDefaultOrg?.id, () => props.projectId], fetch, {
  immediate: true,
});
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
// The impact sections that have rows.
const sections = computed(() =>
  SECTIONS.map((section) => ({
    ...section,
    rows: rows.value.filter((row) => row.impact === section.level),
  })).filter((section) => section.rows.length > 0),
);

// Rows of the too new list while expanded; they share the sheet with the eligible rows.
const tooNewRows = ref<AvailableUpdate[]>([]);
// Next and previous follow the page: each section in turn, then the too new rows.
const selection = useUpdateSelection(
  computed(() => [
    ...sections.value.flatMap((section) => section.rows),
    ...tooNewRows.value,
  ]),
  useTemplateRef("list"),
);
const { inline, selectedKey } = selection;
// A linked key no eligible row has, which the too new list may hold.
const linkedKey = computed(() => {
  const key = selectedKey.value;
  if (!key || loading.value || error.value) return null;
  return rows.value.some((row) => row.key === key) ? null : key;
});

function placed(): void {
  void fetch();
  emit("placed");
}

const emptyDescription = computed(() =>
  props.projectId
    ? "Every dependency this project declares is on its newest eligible version."
    : "Every dependency your projects declare is on its newest eligible version.",
);
</script>

<template>
  <!-- Holds both lists, so the sheet hands focus back to a row in either. -->
  <div ref="list" class="contents">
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
      :description="emptyDescription"
    />
    <section v-else aria-label="Available updates" class="flex flex-col gap-6">
      <section
        v-for="section in sections"
        :key="section.level"
        :aria-labelledby="`${idPrefix}-${section.level}`"
        class="flex flex-col gap-2"
      >
        <h2
          :id="`${idPrefix}-${section.level}`"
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
                @placed="placed"
              />
            </template>
          </UpdateRow>
        </ul>
      </section>
    </section>
    <!-- Kept through a reload of the list, so a hold placed from it keeps it open. -->
    <TooNewUpdates
      v-if="!error && userStore.getDefaultOrg && tooNewCount > 0"
      :org-id="userStore.getDefaultOrg.id"
      :project-id="projectId"
      :count="tooNewCount"
      :eligible-on="tooNewEligibleOn"
      :inline="inline"
      :selected-key="selectedKey"
      :linked-key="linkedKey"
      @placed="placed"
      @update:rows="tooNewRows = $event"
      @select="selection.toggle"
      @deselect="selection.close"
    />
    <UpdateSheet
      :row="selection.sheetRow.value"
      :previous="selection.previous.value"
      :next="selection.next.value"
      @close="selection.close"
      @move="selection.show"
      @close-auto-focus="selection.restoreFocus"
    />
  </div>
</template>
