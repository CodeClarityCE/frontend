<script setup lang="ts">
import { Download } from "@lucide/vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";

import { isOrgAdmin } from "@/codeclarity_components/organizations/organization.entity";
import { Button } from "@/shadcn/ui/button";
import { useUserStore } from "@/stores/user";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { saveBlob } from "@/utils/download";
import { errorToast } from "@/utils/toasts";

import {
  AI_SCAN_STATUS_LABELS,
  type AiScanDetail,
  AiScanMode,
} from "../ai-scan.entity";
import { consentBy } from "../ai-scan-endpoint.entity";
import { costText, tokensText } from "../ai-scan-live";
import { AiScansRepository } from "../ai-scans.repository";

// The scan's configuration, source state, timings and record.
const props = defineProps<{
  projectId: string;
  scan: AiScanDetail;
  projectName?: string | undefined;
}>();

const userStore = useUserStore();
const repository = new AiScansRepository();
const downloading = ref(false);

// Records hold the project's source, so only admins may download them.
const canDownload = computed(
  () =>
    isOrgAdmin(userStore.getDefaultOrg?.role) && props.scan.started_on !== null,
);

async function downloadRecord(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || downloading.value) return;
  downloading.value = true;
  try {
    const blob = await repository.downloadRecord({
      orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
    const name = (props.projectName ?? props.projectId).replace(
      /[^A-Za-z0-9._-]/g,
      "_",
    );
    saveBlob(blob, `${name}-ai-scan-${props.scan.id}-record.tar.zst`);
  } catch (err) {
    errorToast(
      err instanceof BusinessLogicError
        ? err.error_message
        : "Could not download the scan record",
    );
  } finally {
    downloading.value = false;
  }
}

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
    <template v-if="costText(props.scan)">
      <dt class="text-muted-foreground">Cost</dt>
      <dd>{{ costText(props.scan) }}</dd>
    </template>
    <template v-if="tokensText(props.scan)">
      <dt class="text-muted-foreground">Tokens</dt>
      <dd>{{ tokensText(props.scan) }}</dd>
    </template>
    <template v-if="props.scan.consent">
      <dt class="text-muted-foreground">Consent</dt>
      <dd>
        {{ consentBy(props.scan.consent) }}
        <code
          class="ml-1 text-xs text-muted-foreground"
          :title="`Consent id ${props.scan.consent.id}, as in the scan record`"
          >{{ props.scan.consent.id }}</code
        >
      </dd>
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
    <template v-if="props.scan.record_deleted_at">
      <dt class="text-muted-foreground">Scan record</dt>
      <dd>
        Record deleted on
        {{ formatShortDate(props.scan.record_deleted_at) }}; findings and
        decisions are kept
      </dd>
    </template>
    <template v-else-if="canDownload">
      <dt class="text-muted-foreground">Scan record</dt>
      <dd>
        <Button
          variant="outline"
          size="sm"
          :disabled="downloading"
          @click="downloadRecord"
        >
          <Download class="size-4" aria-hidden="true" />
          Download record
        </Button>
        <p class="mt-1 text-muted-foreground">
          Contains your source code as sent to the model.
        </p>
      </dd>
    </template>
  </dl>
</template>
