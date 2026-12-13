<script setup lang="ts">
import { ArrowLeft, Download } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import { PageHeading, PreviewBadge, StatusBadge } from "@/base_components/page";
import { MemberRole } from "@/codeclarity_components/organizations/organization.entity";
import type { Project } from "@/codeclarity_components/projects/project.entity";
import { ProjectRepository } from "@/codeclarity_components/projects/project.repository";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shadcn/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { useStateStore } from "@/stores/state";
import { useUserStore } from "@/stores/user";
import { formatShortDate } from "@/utils/dateUtils";
import { saveBlob } from "@/utils/download";
import { errorToast } from "@/utils/toasts";
import { useWaitingTitle } from "@/utils/waiting-title";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScanDetail,
  AiScanStatus,
  isActiveScan,
} from "./ai-scan.entity";
import { AI_SCAN_STATUS_TONES } from "./ai-scan-status";
import { AiScansRepository } from "./ai-scans.repository";
import AiScanBanner from "./components/AiScanBanner.vue";
import AiScanDetails from "./components/AiScanDetails.vue";
import AiScanFindings from "./components/AiScanFindings.vue";
import AiScanLive from "./components/AiScanLive.vue";
import AiScanStepper from "./components/AiScanStepper.vue";
import AiScanStopButton from "./components/AiScanStopButton.vue";
import { useActivePolling } from "./use-active-polling";

// One AI scan: its findings, live view and details.
const props = defineProps<{ projectId: string; scanId: string }>();

const state = useStateStore();
state.$reset();
state.page = "projects";

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const auth = useAuthStore();
const repository = new AiScansRepository();
const projects = new ProjectRepository();

const orgId = computed(() => userStore.getDefaultOrg?.id);
// MODERATOR and up stop any active scan of the organization.
const canStop = computed(() => {
  const role = userStore.getDefaultOrg?.role;
  return role !== undefined && role <= MemberRole.MODERATOR;
});
const scan = ref<AiScanDetail | null>(null);
const project = ref<Project | null>(null);
const error = ref(false);
const exporting = ref(false);

const TABS = ["findings", "live", "details"] as const;
type ScanTab = (typeof TABS)[number];
const activeTab = computed<ScanTab>(() => {
  const asked = route.query.tab;
  return TABS.find((t) => t === asked) ?? "findings";
});
function selectTab(value: string | number): void {
  void router.replace({
    query: { ...route.query, tab: value === "findings" ? undefined : value },
  });
}

async function load(): Promise<void> {
  if (!orgId.value || !auth.getAuthenticated) return;
  error.value = false;
  try {
    const [loadedScan, loadedProject] = await Promise.all([
      repository.getScan({
        orgId: orgId.value,
        projectId: props.projectId,
        scanId: props.scanId,
        handleBusinessErrors: true,
      }),
      projects.getProjectById({
        orgId: orgId.value,
        projectId: props.projectId,
        handleBusinessErrors: true,
      }),
    ]);
    scan.value = loadedScan;
    project.value = loadedProject.data;
  } catch {
    error.value = true;
  }
}
watch([orgId, () => props.scanId], load, { immediate: true });

// Rereads the scan every 5 seconds until it reaches a final state.
async function refresh(): Promise<void> {
  if (!orgId.value) return;
  scan.value = await repository.getScan({
    orgId: orgId.value,
    projectId: props.projectId,
    scanId: props.scanId,
    handleBusinessErrors: true,
  });
}
useActivePolling(refresh, () =>
  scan.value ? isActiveScan(scan.value.status) : false,
);

// The tab title says when this scan waits for its starter, the user.
useWaitingTitle(() =>
  scan.value?.status === AiScanStatus.WAITING_FOR_USER &&
  scan.value.started_by_me
    ? 1
    : 0,
);

async function exportSarif(): Promise<void> {
  if (!orgId.value || exporting.value) return;
  exporting.value = true;
  try {
    const blob = await repository.downloadSarif({
      orgId: orgId.value,
      projectId: props.projectId,
      scanId: props.scanId,
      handleBusinessErrors: true,
    });
    const name = (project.value?.name ?? props.projectId).replace(
      /[^A-Za-z0-9._-]/g,
      "_",
    );
    saveBlob(blob, `${name}-ai-scan-${props.scanId}.sarif`);
  } catch {
    errorToast("Could not export the findings as SARIF");
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-6 p-8">
    <RouterLink
      :to="{ name: 'project', params: { projectId: props.projectId } }"
      class="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" class="size-4" />
      {{ project?.name ?? "Project" }}
    </RouterLink>

    <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
      <AlertDescription>The AI scan could not be loaded.</AlertDescription>
      <Button variant="outline" class="w-fit" @click="load">Try again</Button>
    </Alert>
    <div
      v-else-if="!scan || !orgId"
      role="status"
      aria-label="Loading the AI scan"
      class="flex flex-col gap-3"
    >
      <Skeleton class="h-9 w-1/3" />
      <Skeleton class="h-20 w-full" />
    </div>
    <template v-else>
      <PageHeading>
        <span class="flex flex-wrap items-center gap-2">
          AI scan of {{ formatShortDate(scan.created_on) }}
          <PreviewBadge />
          <StatusBadge
            :tone="AI_SCAN_STATUS_TONES[scan.status]"
            :label="AI_SCAN_STATUS_LABELS[scan.status]"
          />
        </span>
        <template #actions>
          <AiScanStopButton
            v-if="canStop && isActiveScan(scan.status)"
            :org-id="orgId"
            :project-id="props.projectId"
            :scan="scan"
            size="sm"
            @stopped="() => void refresh().catch(() => undefined)"
          />
          <Button
            variant="outline"
            size="sm"
            :disabled="exporting"
            @click="exportSarif"
          >
            <Download aria-hidden="true" />
            Export SARIF
          </Button>
        </template>
      </PageHeading>

      <AiScanBanner />
      <AiScanStepper v-if="isActiveScan(scan.status)" :scan="scan" />

      <Tabs :model-value="activeTab" @update:model-value="selectTab">
        <TabsList aria-label="AI scan" class="w-fit">
          <TabsTrigger value="findings">Findings</TabsTrigger>
          <TabsTrigger value="live">Live</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
        </TabsList>
        <TabsContent value="findings" class="pt-4">
          <AiScanFindings
            :org-id="orgId"
            :project-id="props.projectId"
            :scan="scan"
          />
        </TabsContent>
        <TabsContent value="live" class="pt-4">
          <AiScanLive
            :org-id="orgId"
            :project-id="props.projectId"
            :scan="scan"
          />
        </TabsContent>
        <TabsContent value="details" class="pt-4">
          <AiScanDetails
            :project-id="props.projectId"
            :scan="scan"
            :project-name="project?.name"
          />
        </TabsContent>
      </Tabs>
    </template>
  </div>
</template>
