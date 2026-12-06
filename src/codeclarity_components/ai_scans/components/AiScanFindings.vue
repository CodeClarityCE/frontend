<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Checkbox } from "@/shadcn/ui/checkbox";
import { Label } from "@/shadcn/ui/label";
import { Skeleton } from "@/shadcn/ui/skeleton";

import type {
  AiScanDetail,
  FindingFilters,
  FindingList,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";

import AiScanFindingRow from "./AiScanFindingRow.vue";

// The scan's findings; the toggles live in the URL so a reload keeps them.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScanDetail;
}>();

const FILTERS = ["show_refuted", "show_reviewed", "new_only"] as const;
type FilterKey = (typeof FILTERS)[number];

const route = useRoute();
const router = useRouter();
const repository = new AiScansRepository();
const list = ref<FindingList | null>(null);
const error = ref(false);

function filters(): FindingFilters {
  return Object.fromEntries(
    FILTERS.map((key) => [key, route.query[key] === "true"]),
  );
}

// Follows a click at once; the URL catches up after the navigation.
const shown = reactive<Record<FilterKey, boolean>>(
  Object.fromEntries(
    FILTERS.map((key) => [key, route.query[key] === "true"]),
  ) as Record<FilterKey, boolean>,
);

function isOn(key: FilterKey): boolean {
  return shown[key];
}

function toggle(key: FilterKey, on: boolean | "indeterminate"): void {
  shown[key] = on === true;
  const query = Object.fromEntries(
    FILTERS.map((k) => [k, shown[k] ? "true" : undefined]),
  );
  void router.replace({ query: { ...route.query, ...query } });
}

async function load(): Promise<void> {
  error.value = false;
  try {
    list.value = await repository.listFindings({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      filters: filters(),
      handleBusinessErrors: true,
    });
  } catch {
    error.value = true;
  }
}
watch(() => [props.scan.id, ...FILTERS.map((key) => route.query[key])], load, {
  immediate: true,
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
      <AlertDescription>The findings could not be loaded.</AlertDescription>
      <Button variant="outline" class="w-fit" @click="load">Try again</Button>
    </Alert>
    <div
      v-else-if="!list"
      role="status"
      aria-label="Loading the findings"
      class="flex flex-col gap-2"
    >
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-10 w-full" />
    </div>
    <template v-else>
      <div class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div class="flex items-center gap-2">
          <Checkbox
            id="ai-findings-refuted"
            :model-value="isOn('show_refuted')"
            @update:model-value="(on) => toggle('show_refuted', on)"
          />
          <Label for="ai-findings-refuted">
            Show refuted and unverified ({{ list.hidden.refuted_unverified }})
          </Label>
        </div>
        <div class="flex items-center gap-2">
          <Checkbox
            id="ai-findings-reviewed"
            :model-value="isOn('show_reviewed')"
            @update:model-value="(on) => toggle('show_reviewed', on)"
          />
          <Label for="ai-findings-reviewed">
            Show reviewed ({{ list.hidden.reviewed }})
          </Label>
        </div>
        <div class="flex items-center gap-2">
          <Checkbox
            id="ai-findings-new"
            :model-value="isOn('new_only')"
            @update:model-value="(on) => toggle('new_only', on)"
          />
          <Label for="ai-findings-new">Only new ({{ list.new_count }})</Label>
        </div>
      </div>

      <p
        v-if="list.findings.length === 0"
        class="text-sm text-muted-foreground"
      >
        No findings to show. The toggles above list the ones hidden by default.
      </p>
      <div v-else class="overflow-x-auto rounded-card border">
        <table aria-label="Findings" class="w-full text-sm">
          <thead class="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" class="px-3 py-2 font-medium">Finding</th>
              <th scope="col" class="px-3 py-2 font-medium">Severity</th>
              <th scope="col" class="px-3 py-2 font-medium">Location</th>
              <th scope="col" class="px-3 py-2 font-medium">Verifier</th>
              <th scope="col" class="px-3 py-2 font-medium">Review</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <AiScanFindingRow
              v-for="finding in list.findings"
              :key="finding.id"
              :finding="finding"
              :project-id="props.projectId"
              :scan-id="props.scan.id"
              :link-base="props.scan.link_base"
            />
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
