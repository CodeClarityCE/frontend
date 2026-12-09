<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/shadcn/ui/toggle-group";

import {
  type AiScanDetail,
  type AiScanHypothesis,
  FindingReviewState,
  type FindingRow,
  isActiveScan,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";
import {
  findingGroups,
  findingsSummary,
  VERDICT_GROUPS,
} from "../finding-groups";
import { coverageText } from "../scan-coverage";

import AiScanFindingRow from "./AiScanFindingRow.vue";

// The scan's findings by the verifier's verdict; the filter lives in the URL so a reload keeps it.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScanDetail;
}>();

const FILTERS = [
  { value: "all", label: "All", empty: "" },
  {
    value: "to_review",
    label: "To review",
    empty: "Every finding is reviewed.",
  },
  {
    value: "new",
    label: "New",
    empty: "An earlier scan already reported every finding.",
  },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const id = useId();
const route = useRoute();
const router = useRouter();
const repository = new AiScansRepository();
const findings = ref<FindingRow[] | null>(null);
const error = ref(false);
const hypotheses = ref<AiScanHypothesis[]>([]);
const coverage = computed(() =>
  isActiveScan(props.scan.status) ? null : coverageText(hypotheses.value),
);

const filter = computed<Filter>(
  () => FILTERS.find((f) => f.value === route.query.show)?.value ?? "all",
);

function setFilter(value: unknown): void {
  const next = FILTERS.find((f) => f.value === value)?.value;
  if (!next) return;
  void router.replace({
    query: { ...route.query, show: next === "all" ? undefined : next },
  });
}

function matches(finding: FindingRow, by: Filter): boolean {
  if (by === "to_review")
    return finding.review_state === FindingReviewState.UNREVIEWED;
  return by === "all" || finding.is_new === true;
}
const count = (by: Filter): number =>
  (findings.value ?? []).filter((f) => matches(f, by)).length;

// Picked when the list loads or the filter changes, so a row stays in place once reviewed.
const shownIds = ref(new Set<string>());
watch([findings, filter], () => {
  shownIds.value = new Set(
    (findings.value ?? [])
      .filter((f) => matches(f, filter.value))
      .map((f) => f.id),
  );
});

const groups = computed(() => {
  const by = findingGroups(
    (findings.value ?? []).filter((f) => shownIds.value.has(f.id)),
  );
  return VERDICT_GROUPS.map((g) => ({ ...g, findings: by[g.key] })).filter(
    (g) => g.findings.length > 0,
  );
});
const toReview = computed(() => count("to_review"));

function setReviewed(finding: FindingRow, state: FindingReviewState): void {
  finding.review_state = state;
  finding.review_expires_on = null;
  finding.carried_from_scan_on = null;
  finding.found_again = false;
}

async function load(): Promise<void> {
  error.value = false;
  try {
    findings.value = await repository.listFindings({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
  } catch {
    error.value = true;
  }
}
watch(() => [props.scan.id, props.scan.status], load, { immediate: true });

// The list is complete without the coverage line, so a failed read only leaves it out.
async function loadCoverage(): Promise<void> {
  if (isActiveScan(props.scan.status)) return;
  try {
    hypotheses.value = await repository.listHypotheses({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
  } catch {
    hypotheses.value = [];
  }
}
watch(() => [props.scan.id, props.scan.status], loadCoverage, {
  immediate: true,
});
</script>

<template>
  <div class="@container flex flex-col gap-4">
    <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
      <AlertDescription>The findings could not be loaded.</AlertDescription>
      <Button variant="outline" class="w-fit" @click="load">Try again</Button>
    </Alert>
    <div
      v-else-if="!findings"
      role="status"
      aria-label="Loading the findings"
      class="flex flex-col gap-2"
    >
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-10 w-full" />
    </div>
    <p v-else-if="findings.length === 0" class="text-sm text-muted-foreground">
      {{
        isActiveScan(props.scan.status)
          ? "No findings yet."
          : "This scan reported no findings."
      }}
      {{ coverage }}
    </p>
    <template v-else>
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 class="text-lg font-semibold">{{ findingsSummary(findings) }}</h2>
          <p class="text-sm text-muted-foreground">
            {{
              toReview > 0 ? `${toReview} still to review.` : "All reviewed."
            }}
            Severities are the model's estimates.
          </p>
          <p v-if="coverage" class="text-sm text-muted-foreground">
            {{ coverage }}
          </p>
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Findings to show"
          :model-value="filter"
          @update:model-value="setFilter"
        >
          <ToggleGroupItem v-for="f in FILTERS" :key="f.value" :value="f.value">
            {{ f.label }} ({{ count(f.value) }})
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <p v-if="groups.length === 0" class="text-sm text-muted-foreground">
        {{ FILTERS.find((f) => f.value === filter)?.empty }}
      </p>
      <section
        v-for="g in groups"
        :key="g.key"
        :aria-labelledby="`${id}-${g.key}`"
        class="rounded-card border"
      >
        <div class="p-3">
          <h3 :id="`${id}-${g.key}`" class="font-medium text-foreground-strong">
            {{ g.title }} ({{ g.findings.length }})
          </h3>
          <p class="text-sm text-muted-foreground">{{ g.about }}</p>
        </div>
        <ul :aria-label="g.title" class="divide-y border-t">
          <li v-for="finding in g.findings" :key="finding.id" class="p-3">
            <AiScanFindingRow
              :finding="finding"
              :org-id="props.orgId"
              :project-id="props.projectId"
              :scan-id="props.scan.id"
              :link-base="props.scan.link_base"
              @reviewed="(state) => setReviewed(finding, state)"
            />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
