<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import { MemberRole } from "@/codeclarity_components/organizations/organization.entity";
import { Badge } from "@/shadcn/ui/badge";
import { Progress } from "@/shadcn/ui/progress";
import { useUserStore } from "@/stores/user";
import { formatShortDate } from "@/utils/dateUtils";
import { logger } from "@/utils/logger";
import { infoToast } from "@/utils/toasts";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScanCheckpoint,
  AiScanCheckpointStatus,
  type AiScanDetail,
  isActiveScan,
} from "../ai-scan.entity";
import {
  currentStep,
  modelActivity,
  type TimelineDecision,
  timelineEntry,
  triageProgress,
} from "../ai-scan-live";
import { AiScansRepository } from "../ai-scans.repository";

import AiScanHypotheses from "./AiScanHypotheses.vue";
import AiScanProgressLine from "./AiScanProgressLine.vue";
import AiScanQueue from "./AiScanQueue.vue";
import CheckpointAnswer from "./CheckpointAnswer.vue";

// The Live tab: current step, progress line and the timeline of answered checkpoints.
// The page polls the scan; each new scan read reloads the checkpoints.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScanDetail;
}>();

const repository = new AiScansRepository();
const userStore = useUserStore();
const checkpoints = ref<AiScanCheckpoint[] | null>(null);

// At most one checkpoint waits at a time.
const waiting = computed(
  () =>
    checkpoints.value?.find(
      (cp) => cp.status === AiScanCheckpointStatus.WAITING,
    ) ?? null,
);

// Moderators and admins answer, like they start scans.
const canAnswer = computed(() => {
  const role = userStore.getDefaultOrg?.role;
  return role !== undefined && role <= MemberRole.MODERATOR;
});

// Checkpoints answered from this tab, so only answers from elsewhere get a toast.
const answeredHere = new Set<string>();

// Says who answered a checkpoint this tab was showing as waiting.
function noticeAnsweredElsewhere(
  before: AiScanCheckpoint | null,
  now: AiScanCheckpoint[],
): void {
  if (!before || answeredHere.has(before.id)) return;
  const cp = now.find((c) => c.id === before.id);
  if (cp?.status !== AiScanCheckpointStatus.ANSWERED) return;
  const who = timelineEntry(cp, props.scan.mode).decider;
  const on = cp.answered_on
    ? ` on ${formatShortDate(cp.answered_on, { time: true })}`
    : "";
  infoToast(`${who} answered this checkpoint${on}`);
}

async function load(): Promise<void> {
  try {
    const before = waiting.value;
    const now = await repository.listCheckpoints({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
    noticeAnsweredElsewhere(before, now);
    checkpoints.value = now;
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
const triage = computed(() => triageProgress(props.scan));

// Not known until the checkpoints are read: the last answer may be newer than the last response.
const activity = computed(() =>
  checkpoints.value === null
    ? null
    : modelActivity(props.scan, checkpoints.value, new Date()),
);

// Once triage picked, while the passes run; a waiting checkpoint shows its own list.
const showQueue = computed(
  () =>
    isActiveScan(props.scan.status) &&
    checkpoints.value !== null &&
    !waiting.value &&
    props.scan.progress?.hypothesesLeft !== undefined &&
    props.scan.progress.hypothesesCap === undefined,
);

// The triage checkpoint's own table already lists every hypothesis.
const showHypotheses = computed(
  () =>
    !!props.scan.progress?.hypothesesFound &&
    props.scan.stage !== "checkpoint:triage",
);

const answered = computed(() =>
  (checkpoints.value ?? [])
    .filter((cp) => cp.status === AiScanCheckpointStatus.ANSWERED)
    .map((cp) => ({ cp, entry: timelineEntry(cp, props.scan.mode) })),
);

// Past checkpoints show one line each; these are opened.
const opened = ref<Record<string, boolean>>({});

const MARK_LABELS = { suggested: "Suggested", typed: "Typed" } as const;

function answeredLine(decider: string, on: string | null): string {
  return on ? `${decider}, ${formatShortDate(on, { time: true })}` : decider;
}

// After an answer from here, or a refusal, the list is read again at once.
function settled(cp: AiScanCheckpoint, outcome: string): void {
  if (outcome === "done") answeredHere.add(cp.id);
  void load();
}

const decisionLine = (d: TimelineDecision): string => {
  if (!d.id) return d.text;
  return d.summary ? `${d.id} ${d.summary}: ${d.text}` : `${d.id}: ${d.text}`;
};
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-2 rounded-card border p-4">
      <!-- A waiting checkpoint says so itself, right below. -->
      <p v-if="!waiting" class="font-medium text-foreground-strong">
        <template v-if="step">{{ step }}</template>
        <template v-else>
          This scan {{ AI_SCAN_STATUS_LABELS[props.scan.status].toLowerCase() }}
          <template v-if="props.scan.ended_on">
            on {{ formatShortDate(props.scan.ended_on, { time: true }) }}
          </template>
        </template>
      </p>
      <template v-if="triage">
        <p v-if="triage.slice" class="text-sm">
          {{ triage.slice.key }} {{ triage.slice.title }}
        </p>
        <Progress
          :model-value="(triage.done / triage.total) * 100"
          :aria-label="`${triage.done} of ${triage.total} slices triaged`"
          class="max-w-md"
        />
      </template>
      <AiScanProgressLine :scan="props.scan" />
      <p v-if="activity" class="text-sm text-muted-foreground">
        {{ activity }}
      </p>
      <AiScanHypotheses
        v-if="showHypotheses"
        :org-id="props.orgId"
        :project-id="props.projectId"
        :scan="props.scan"
      />
    </div>

    <AiScanQueue
      v-if="showQueue"
      :org-id="props.orgId"
      :project-id="props.projectId"
      :scan="props.scan"
      :can-skip="canAnswer"
    />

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
      <p class="text-sm text-muted-foreground">
        Since {{ formatShortDate(waiting.created_on, { time: true }) }}.
      </p>
      <CheckpointAnswer
        :key="waiting.id"
        :org-id="props.orgId"
        :project-id="props.projectId"
        :scan="props.scan"
        :checkpoint="waiting"
        :can-answer="canAnswer"
        @settled="(outcome) => waiting && settled(waiting, outcome)"
      />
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
          class="flex flex-col gap-1"
        >
          <div class="flex flex-wrap items-baseline gap-x-3">
            <h4 class="font-medium text-foreground-strong">
              {{ entry.title }}
            </h4>
            <button
              v-if="entry.counts"
              type="button"
              class="flex items-baseline gap-1 text-left text-sm hover:underline"
              :aria-expanded="opened[cp.id] ?? false"
              :aria-label="`${entry.title}: ${entry.counts}`"
              @click="opened[cp.id] = !opened[cp.id]"
            >
              <ChevronRight
                class="size-4 shrink-0 text-muted-foreground transition-transform"
                :class="{ 'rotate-90': opened[cp.id] }"
                aria-hidden="true"
              />
              {{ entry.counts }}
            </button>
            <span class="text-sm text-muted-foreground">{{
              answeredLine(entry.decider, cp.answered_on)
            }}</span>
          </div>
          <ul
            v-if="!entry.counts || opened[cp.id]"
            class="flex flex-col gap-1 text-sm"
          >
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
