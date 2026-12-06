<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";

import { PreviewBadge, SeverityBadge } from "@/base_components/page";
import { formatShortDate } from "@/utils/dateUtils";

import { type FindingRow, REVIEW_STATE_LABELS } from "../ai-scan.entity";
import {
  aiFindingSeverity,
  locationText,
  locationUrl,
  overlapMarks,
  verifierLabel,
  weaknessText,
} from "../finding-display";

// One finding in the scan's list.
const props = defineProps<{
  finding: FindingRow;
  projectId: string;
  scanId: string;
  linkBase: string | null;
}>();

const level = computed(() => aiFindingSeverity(props.finding.severity));
const weakness = computed(() => weaknessText(props.finding));
const url = computed(() =>
  props.finding.file
    ? locationUrl(props.linkBase, props.finding.file, props.finding.line)
    : null,
);
const verifier = computed(() => verifierLabel(props.finding));
</script>

<template>
  <tr class="align-top">
    <td class="px-3 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono font-semibold">{{ props.finding.key }}</span>
        <span
          v-if="props.finding.is_new"
          class="rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-subtle-foreground"
          >New</span
        >
        <PreviewBadge />
      </div>
      <RouterLink
        :to="{
          name: 'aiScanFinding',
          params: {
            projectId: props.projectId,
            scanId: props.scanId,
            findingKey: props.finding.key,
          },
        }"
        class="mt-1 block font-medium text-foreground underline underline-offset-4 hover:no-underline"
      >
        {{ props.finding.summary ?? "(no summary)" }}
      </RouterLink>
      <p class="mt-1 text-xs text-muted-foreground">
        <template v-if="weakness">{{ weakness }}</template>
        <template v-if="weakness && props.finding.owasp"> · </template>
        <template v-if="props.finding.owasp">{{
          props.finding.owasp
        }}</template>
      </p>
      <p
        v-if="props.finding.also.length > 0"
        class="mt-1 text-xs text-muted-foreground"
      >
        also {{ props.finding.also.join(", ") }}
      </p>
      <p
        v-if="props.finding.overlap.length > 0"
        class="mt-1 font-mono text-xs text-muted-foreground"
      >
        {{ overlapMarks(props.finding).join(" ") }}
      </p>
    </td>
    <td class="px-3 py-3">
      <span class="block text-xs text-muted-foreground"
        >Estimated severity
      </span>
      <SeverityBadge v-if="level" :level="level" />
      <span v-else class="text-xs">Not given</span>
      <span class="mt-1 block text-xs text-muted-foreground">
        Confidence {{ props.finding.confidence ?? "not given" }}
      </span>
    </td>
    <td class="px-3 py-3 font-mono text-xs">
      <template v-if="props.finding.file">
        <a
          v-if="url"
          :href="url"
          target="_blank"
          rel="noopener noreferrer"
          class="break-all underline underline-offset-4 hover:no-underline"
          >{{ locationText(props.finding.file, props.finding.line) }}</a
        >
        <span v-else class="break-all">{{
          locationText(props.finding.file, props.finding.line)
        }}</span>
      </template>
    </td>
    <td class="px-3 py-3">
      <span
        class="inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold"
        :class="
          verifier === 'Verifier accepted'
            ? 'bg-success-subtle text-success'
            : verifier === 'Verifier refuted'
              ? 'bg-neutral-subtle text-neutral'
              : 'bg-warning-subtle text-warning'
        "
        >{{ verifier }}</span
      >
      <p
        v-for="flag in props.finding.citation_flags"
        :key="flag"
        class="mt-1 flex items-start gap-1 text-xs text-warning"
      >
        <TriangleAlert aria-hidden="true" class="mt-0.5 size-3 shrink-0" />
        {{ flag }}
      </p>
    </td>
    <td class="px-3 py-3 text-xs">
      {{ REVIEW_STATE_LABELS[props.finding.review_state] }}
      <p
        v-if="props.finding.carried_from_scan_on"
        class="mt-1 text-muted-foreground"
      >
        Reviewed in the scan of
        {{ formatShortDate(props.finding.carried_from_scan_on) }}
      </p>
    </td>
  </tr>
</template>
