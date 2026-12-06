<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";

import { formatShortDate } from "@/utils/dateUtils";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScanDetail,
  AiScanMode,
} from "../ai-scan.entity";

// The scan's configuration, source state and timings.
const props = defineProps<{ projectId: string; scan: AiScanDetail }>();

const MODE_LABELS: Record<AiScanMode, string> = {
  [AiScanMode.COMPANION]: "Companion",
  [AiScanMode.UNATTENDED]: "Unattended",
};

const short = (commit: string | null): string =>
  commit ? commit.slice(0, 7) : "Unknown";

// Findings stay as scanned; a newer analysis commit does not re-check them.
const behind = computed(
  () =>
    props.scan.source_commit !== null &&
    props.scan.latest_analysis_commit !== null &&
    props.scan.source_commit !== props.scan.latest_analysis_commit,
);

const endpointName = computed(() => {
  const name = props.scan.endpoint?.name ?? props.scan.endpoint?.model;
  return typeof name === "string" ? name : null;
});

const when = (date: string | null): string =>
  formatShortDate(date, { time: true, fallback: "Not yet" });
</script>

<template>
  <dl
    class="grid max-w-2xl grid-cols-[max-content_1fr] gap-x-6 gap-y-3 text-sm"
  >
    <dt class="text-muted-foreground">Mode</dt>
    <dd>{{ MODE_LABELS[props.scan.mode] }}</dd>
    <dt class="text-muted-foreground">Status</dt>
    <dd>
      {{ AI_SCAN_STATUS_LABELS[props.scan.status] }}
      <template v-if="props.scan.failure_reason">
        : {{ props.scan.failure_reason }}
      </template>
    </dd>
    <template v-if="endpointName">
      <dt class="text-muted-foreground">Endpoint</dt>
      <dd>{{ endpointName }}</dd>
    </template>
    <dt class="text-muted-foreground">Scanned commit</dt>
    <dd>
      <code :title="props.scan.source_commit ?? undefined">{{
        short(props.scan.source_commit)
      }}</code>
      <RouterLink
        v-if="props.scan.analysis_id"
        :to="{
          name: 'results',
          query: {
            analysis_id: props.scan.analysis_id,
            project_id: props.projectId,
          },
        }"
        class="ml-3 font-medium underline underline-offset-4 hover:no-underline"
        >View the analysis</RouterLink
      >
    </dd>
    <dt class="text-muted-foreground">Latest analysis commit</dt>
    <dd>
      <code :title="props.scan.latest_analysis_commit ?? undefined">{{
        short(props.scan.latest_analysis_commit)
      }}</code>
      <p v-if="behind" class="mt-1 text-muted-foreground">
        The latest analysis is at a newer commit; findings are not re-checked.
      </p>
    </dd>
    <dt class="text-muted-foreground">Queued</dt>
    <dd>{{ when(props.scan.created_on) }}</dd>
    <dt class="text-muted-foreground">Started</dt>
    <dd>{{ when(props.scan.started_on) }}</dd>
    <dt class="text-muted-foreground">Ended</dt>
    <dd>{{ when(props.scan.ended_on) }}</dd>
  </dl>
</template>
