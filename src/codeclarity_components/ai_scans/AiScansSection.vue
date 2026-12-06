<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";

import { PreviewBadge, StatusBadge } from "@/base_components/page";
import {
  isOrgAdmin,
  MemberRole,
} from "@/codeclarity_components/organizations/organization.entity";
import { Badge } from "@/shadcn/ui/badge";
import { Button } from "@/shadcn/ui/button";
import { useUserStore } from "@/stores/user";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { errorToast } from "@/utils/toasts";
import { useWaitingTitle } from "@/utils/waiting-title";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScan,
  AiScanMode,
  AiScanStatus,
  isActiveScan,
} from "./ai-scan.entity";
import { currentStep } from "./ai-scan-live";
import { AI_SCAN_STATUS_TONES } from "./ai-scan-status";
import { AiScansRepository } from "./ai-scans.repository";
import { useActivePolling } from "./use-active-polling";

// The project's AI scans. While the organization has them off, earlier scans stay listed with no
// start button; with none, only ADMINs see a pointer to organization settings.
const props = defineProps<{ orgId: string; projectId: string }>();

const repository = new AiScansRepository();
const router = useRouter();
const userStore = useUserStore();
const scans = ref<AiScan[] | null>(null);
const starting = ref(false);

const enabled = computed(
  () => userStore.getDefaultOrg?.ai_scans_enabled === true,
);

// MODERATOR and up start scans, while the organization has AI scans on.
const canStart = computed(() => {
  const role = userStore.getDefaultOrg?.role;
  return enabled.value && role !== undefined && role <= MemberRole.MODERATOR;
});

const showSection = computed(
  () => scans.value !== null && (enabled.value || scans.value.length > 0),
);
const showTurnOnPointer = computed(
  () =>
    scans.value !== null &&
    !showSection.value &&
    isOrgAdmin(userStore.getDefaultOrg?.role),
);

async function load(): Promise<void> {
  try {
    scans.value = await repository.listScans({
      orgId: props.orgId,
      projectId: props.projectId,
      handleBusinessErrors: true,
    });
  } catch {
    scans.value = null;
  }
}
watch(() => [props.orgId, props.projectId], load, { immediate: true });
// A failed refresh keeps the last list; the next tick tries again.
async function refresh(): Promise<void> {
  scans.value = await repository.listScans({
    orgId: props.orgId,
    projectId: props.projectId,
    handleBusinessErrors: true,
  });
}
useActivePolling(refresh, () =>
  (scans.value ?? []).some((scan) => isActiveScan(scan.status)),
);

// The tab title counts this project's scans waiting for their starter, the user.
useWaitingTitle(
  () =>
    (scans.value ?? []).filter(
      (scan) =>
        scan.status === AiScanStatus.WAITING_FOR_USER && scan.started_by_me,
    ).length,
);

function waitingText(scan: AiScan): string | null {
  if (scan.status !== AiScanStatus.WAITING_FOR_USER || !scan.waiting_since) {
    return null;
  }
  const since = formatShortDate(scan.waiting_since);
  return scan.started_by_me
    ? `Waiting for you since ${since}`
    : `Waiting for an answer since ${since}`;
}

async function start(): Promise<void> {
  if (starting.value) return;
  starting.value = true;
  try {
    const scanId = await repository.createScan({
      orgId: props.orgId,
      projectId: props.projectId,
      mode: AiScanMode.COMPANION,
      handleBusinessErrors: true,
    });
    await router.push({
      name: "aiScan",
      params: { projectId: props.projectId, scanId },
    });
  } catch (err) {
    errorToast(
      err instanceof BusinessLogicError
        ? err.error_message
        : "Could not start the AI scan",
    );
  } finally {
    starting.value = false;
  }
}

function findingsText(scan: AiScan): string {
  const count = scan.finding_count ?? 0;
  return `${count} ${count === 1 ? "finding" : "findings"}`;
}
</script>

<template>
  <p v-if="showTurnOnPointer" class="text-sm text-muted-foreground">
    AI scans are available in preview. Turn on in
    <RouterLink
      :to="{
        name: 'orgs',
        params: { action: 'manage', page: 'main', orgId: props.orgId },
      }"
      class="underline underline-offset-4 hover:no-underline"
      >organization settings</RouterLink
    >
  </p>
  <section
    v-else-if="scans && showSection"
    aria-labelledby="project-ai-scans-heading"
    class="flex flex-col gap-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="project-ai-scans-heading"
        class="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground-strong"
      >
        AI scans
        <PreviewBadge />
      </h2>
      <Button
        v-if="canStart"
        variant="outline"
        size="sm"
        :disabled="starting"
        @click="start"
      >
        New AI scan
      </Button>
    </div>
    <p v-if="scans.length === 0" class="text-sm text-muted-foreground">
      No AI scans yet.
    </p>
    <ul v-else class="flex flex-col divide-y rounded-card border">
      <li
        v-for="scan in scans"
        :key="scan.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
      >
        <RouterLink
          :to="{
            name: 'aiScan',
            params: { projectId: props.projectId, scanId: scan.id },
          }"
          class="font-medium text-foreground underline underline-offset-4 hover:no-underline"
        >
          AI scan of {{ formatShortDate(scan.created_on) }}
        </RouterLink>
        <StatusBadge
          :tone="AI_SCAN_STATUS_TONES[scan.status]"
          :label="AI_SCAN_STATUS_LABELS[scan.status]"
          :busy="
            isActiveScan(scan.status) && scan.status !== 'waiting_for_user'
          "
        />
        <Badge v-if="waitingText(scan)" variant="outline">
          {{ waitingText(scan) }}
        </Badge>
        <span v-if="currentStep(scan)" class="text-sm text-muted-foreground">
          {{ currentStep(scan) }}
        </span>
        <span class="text-sm text-muted-foreground">
          {{ findingsText(scan) }}
          <template v-if="scan.new_finding_count">
            ({{ scan.new_finding_count }} new)
          </template>
        </span>
        <RouterLink
          v-if="scan.analysis_id"
          :to="{
            name: 'results',
            query: {
              analysis_id: scan.analysis_id,
              project_id: props.projectId,
            },
          }"
          class="text-sm underline underline-offset-4 hover:no-underline"
        >
          Analysis
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
