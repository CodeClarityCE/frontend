<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { Badge } from "@/shadcn/ui/badge";
import { formatShortDate } from "@/utils/dateUtils";
import { logger } from "@/utils/logger";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScanCheckpoint,
  AiScanCheckpointStatus,
  type AiScanDetail,
} from "../ai-scan.entity";
import {
  currentStep,
  type TimelineDecision,
  timelineEntry,
} from "../ai-scan-live";
import { AiScansRepository } from "../ai-scans.repository";

import AiScanProgressLine from "./AiScanProgressLine.vue";

// The Live tab: current step, progress line and the timeline of answered checkpoints.
// The page polls the scan; each new scan read reloads the checkpoints.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScanDetail;
}>();

const repository = new AiScansRepository();
const checkpoints = ref<AiScanCheckpoint[] | null>(null);

async function load(): Promise<void> {
  try {
    checkpoints.value = await repository.listCheckpoints({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
  } catch {
    // A failed refresh keeps the last timeline; only the first failure is reported.
    if (checkpoints.value !== null) return;
    logger.warn("Could not load the AI scan checkpoints", {
      component: "AiScanLive",
      organizationId: props.orgId,
      projectId: props.projectId,
    });
    checkpoints.value = [];
  }
}
watch(() => props.scan, load, { immediate: true });

const step = computed(() => currentStep(props.scan));

// At most one checkpoint waits at a time; the answer form takes this block's place.
const waiting = computed(
  () =>
    checkpoints.value?.find(
      (cp) => cp.status === AiScanCheckpointStatus.WAITING,
    ) ?? null,
);
const answered = computed(() =>
  (checkpoints.value ?? [])
    .filter((cp) => cp.status === AiScanCheckpointStatus.ANSWERED)
    .map((cp) => ({ cp, entry: timelineEntry(cp, props.scan.mode) })),
);

const MARK_LABELS = { suggested: "Suggested", typed: "Typed" } as const;

const answeredLine = (decider: string, on: string | null): string =>
  on ? `${decider}, ${formatShortDate(on, { time: true })}` : decider;

const decisionLine = (d: TimelineDecision): string => {
  if (!d.id) return d.text;
  return d.summary ? `${d.id} ${d.summary}: ${d.text}` : `${d.id}: ${d.text}`;
};
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-2 rounded-card border p-4">
      <p class="font-medium text-foreground-strong">
        <template v-if="step">{{ step }}</template>
        <template v-else>
          This scan {{ AI_SCAN_STATUS_LABELS[props.scan.status].toLowerCase() }}
          <template v-if="props.scan.ended_on">
            on {{ formatShortDate(props.scan.ended_on, { time: true }) }}
          </template>
        </template>
      </p>
      <AiScanProgressLine :scan="props.scan" />
    </div>

    <section
      v-if="waiting"
      aria-labelledby="ai-scan-live-waiting-heading"
      class="flex flex-col gap-2 rounded-card border border-warning p-4"
    >
      <h3
        id="ai-scan-live-waiting-heading"
        class="text-base font-semibold text-foreground-strong"
      >
        Waiting for an answer
      </h3>
      <p class="text-sm">
        {{ timelineEntry(waiting, props.scan.mode).title }}, since
        {{ formatShortDate(waiting.created_on, { time: true }) }}.
      </p>
    </section>

    <section
      aria-labelledby="ai-scan-live-timeline-heading"
      class="flex flex-col gap-3"
    >
      <h3
        id="ai-scan-live-timeline-heading"
        class="text-base font-semibold text-foreground-strong"
      >
        Checkpoints
      </h3>
      <p
        v-if="checkpoints !== null && answered.length === 0"
        class="text-sm text-muted-foreground"
      >
        No checkpoint answered yet.
      </p>
      <ol
        v-else
        aria-label="Checkpoint timeline"
        class="flex flex-col gap-3 border-l pl-4"
      >
        <li
          v-for="{ cp, entry } in answered"
          :key="cp.id"
          class="flex flex-col gap-2"
        >
          <div class="flex flex-wrap items-baseline gap-x-3">
            <h4 class="font-medium text-foreground-strong">
              {{ entry.title }}
            </h4>
            <span class="text-sm text-muted-foreground">{{
              answeredLine(entry.decider, cp.answered_on)
            }}</span>
          </div>
          <ul class="flex flex-col gap-1 text-sm">
            <li
              v-for="(d, i) in entry.decisions"
              :key="i"
              class="flex flex-wrap items-center gap-2"
            >
              <span>{{ decisionLine(d) }}</span>
              <Badge v-if="d.mark" variant="outline">
                {{ MARK_LABELS[d.mark] }}
              </Badge>
            </li>
          </ul>
        </li>
      </ol>
    </section>
  </div>
</template>
