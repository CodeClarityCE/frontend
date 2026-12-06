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
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { errorToast } from "@/utils/toasts";
import { useWaitingTitle } from "@/utils/waiting-title";

import {
  type ActiveAiScan,
  AI_SCAN_STATUS_LABELS,
  type AiScan,
  type AiScanEarlierRun,
  type AiScanMode,
  AiScanStatus,
  isActiveScan,
} from "./ai-scan.entity";
import type { AiScanEndpoint } from "./ai-scan-endpoint.entity";
import { AiScanEndpointsRepository } from "./ai-scan-endpoints.repository";
import { currentStep, isResuming } from "./ai-scan-live";
import { activeScansOf, queuePlace } from "./ai-scan-queue";
import { AI_SCAN_STATUS_TONES } from "./ai-scan-status";
import { AiScansRepository } from "./ai-scans.repository";
import AiScanStartDialog from "./AiScanStartDialog.vue";
import AiScanStopButton from "./components/AiScanStopButton.vue";
import { useActivePolling } from "./use-active-polling";

// The project's AI scans; while they cannot start, ADMINs see a pointer to organization settings.
const props = withDefaults(
  defineProps<{ orgId: string; projectId: string; hostedAllowed?: boolean }>(),
  { hostedAllowed: true },
);

const repository = new AiScansRepository();
const endpointsRepository = new AiScanEndpointsRepository();
const router = useRouter();
const userStore = useUserStore();
const scans = ref<AiScan[] | null>(null);
const endpoints = ref<AiScanEndpoint[]>([]);
const starting = ref(false);
const dialogOpen = ref(false);
const earlierRun = ref<AiScanEarlierRun | null>(null);
const refusal = ref<{ message: string; scans: ActiveAiScan[] } | null>(null);
const cancelling = ref<string | null>(null);

const enabled = computed(
  () => userStore.getDefaultOrg?.ai_scans_enabled === true,
);

const usable = computed(() => enabled.value && endpoints.value.length > 0);

// MODERATOR and up start scans, while the organization has AI scans on and an endpoint.
const canStart = computed(() => {
  const role = userStore.getDefaultOrg?.role;
  return usable.value && role !== undefined && role <= MemberRole.MODERATOR;
});

// MODERATOR and up cancel queued scans and stop the others, also while AI scans are off.
const canCancel = computed(() => {
  const role = userStore.getDefaultOrg?.role;
  return role !== undefined && role <= MemberRole.MODERATOR;
});

const showSection = computed(
  () => scans.value !== null && (usable.value || scans.value.length > 0),
);
// ADMINs see it whenever scans cannot start, also above earlier scans.
const showPointer = computed(
  () =>
    scans.value !== null &&
    !usable.value &&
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
  try {
    endpoints.value = await endpointsRepository.list({
      orgId: props.orgId,
      handleBusinessErrors: true,
    });
  } catch {
    endpoints.value = [];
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

// Opening the dialog clears an earlier refusal and looks for a finished scan of the commit.
watch(dialogOpen, async (isOpen) => {
  if (!isOpen) return;
  refusal.value = null;
  earlierRun.value = null;
  try {
    earlierRun.value = await repository.earlierRun({
      orgId: props.orgId,
      projectId: props.projectId,
      handleBusinessErrors: true,
    });
  } catch {
    earlierRun.value = null;
  }
});

async function cancel(scan: AiScan): Promise<void> {
  if (cancelling.value) return;
  cancelling.value = scan.id;
  try {
    await repository.stopScan({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: scan.id,
      handleBusinessErrors: true,
    });
  } catch (err) {
    // A scan that started or ended meanwhile shows its new state after the refresh.
    if (
      !(err instanceof BusinessLogicError) ||
      err.error_code !== APIErrors.AiScanNotActive
    ) {
      errorToast("Could not cancel the AI scan");
    }
  } finally {
    cancelling.value = null;
  }
  await refresh().catch(() => undefined);
}

async function start(endpointId: string, mode: AiScanMode): Promise<void> {
  if (starting.value) return;
  starting.value = true;
  try {
    const scanId = await repository.createScan({
      orgId: props.orgId,
      projectId: props.projectId,
      mode,
      endpointId,
      handleBusinessErrors: true,
    });
    await router.push({
      name: "aiScan",
      params: { projectId: props.projectId, scanId },
    });
  } catch (err) {
    const active = activeScansOf(err);
    if (err instanceof BusinessLogicError && active.length > 0) {
      refusal.value = { message: err.error_message, scans: active };
    } else if (
      err instanceof BusinessLogicError &&
      err.error_code === APIErrors.AiScanEndpointUnavailable
    ) {
      errorToast(
        "This endpoint was removed or fails its check. Choose another one",
      );
      await load();
    } else if (
      err instanceof BusinessLogicError &&
      (err.error_code === APIErrors.AiScanEndpointConsentRequired ||
        err.error_code === APIErrors.AiScanHostedNotAllowed)
    ) {
      // Consent or the project setting changed meanwhile.
      errorToast(err.error_message);
      await load();
    } else {
      errorToast(
        err instanceof BusinessLogicError
          ? err.error_message
          : "Could not start the AI scan",
      );
    }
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
  <p v-if="showPointer" class="text-sm text-muted-foreground">
    <template v-if="endpoints.length === 0">Add a model endpoint in </template>
    <template v-else>AI scans are available in preview. Turn on in </template>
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
    v-if="scans && showSection"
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
        @click="dialogOpen = true"
      >
        New AI scan
      </Button>
      <AiScanStartDialog
        v-model:open="dialogOpen"
        :endpoints="endpoints"
        :hosted-allowed="props.hostedAllowed"
        :starting="starting"
        :earlier-run="earlierRun"
        :refusal="refusal"
        @start="(id, mode) => void start(id, mode)"
      />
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
        <span
          v-if="
            scan.status === 'queued' && !isResuming(scan) && scan.queue_position
          "
          class="text-sm text-muted-foreground"
        >
          {{ queuePlace(scan.queue_position) }}
        </span>
        <Button
          v-if="scan.status === 'queued' && !isResuming(scan) && canCancel"
          variant="outline"
          size="sm"
          :disabled="cancelling === scan.id"
          :aria-label="`Cancel the AI scan of ${formatShortDate(scan.created_on)}`"
          @click="void cancel(scan)"
        >
          Cancel
        </Button>
        <AiScanStopButton
          v-else-if="isActiveScan(scan.status) && canCancel"
          :org-id="props.orgId"
          :project-id="props.projectId"
          :scan="scan"
          size="sm"
          @stopped="() => void refresh().catch(() => undefined)"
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
