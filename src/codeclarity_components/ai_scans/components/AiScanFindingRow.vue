<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";
import { computed, ref, useId } from "vue";
import { RouterLink } from "vue-router";

import { SeverityBadge } from "@/base_components/page";
import { Button } from "@/shadcn/ui/button";
import { Label } from "@/shadcn/ui/label";
import { Textarea } from "@/shadcn/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/shadcn/ui/toggle-group";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { successToast } from "@/utils/toasts";

import {
  FindingReviewState,
  type FindingRow,
  type NewFindingReview,
  REVIEW_STATE_LABELS,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";
import {
  aiFindingSeverity,
  locationText,
  locationUrl,
  weaknessText,
} from "../finding-display";
import { flaggedQuotes, verdictReason } from "../finding-groups";

// One finding in the scan's list, with the verifier's reason and a review that saves at once.
const props = defineProps<{
  finding: FindingRow;
  orgId: string;
  projectId: string;
  scanId: string;
  linkBase: string | null;
}>();
const emit = defineEmits<{ reviewed: [state: FindingReviewState] }>();

const OPTIONS = [
  { value: FindingReviewState.CONFIRMED, label: "Confirmed" },
  { value: FindingReviewState.FALSE_POSITIVE, label: "False positive" },
  { value: FindingReviewState.UNREVIEWED, label: "Decide later" },
];

const id = useId();
const repository = new AiScansRepository();
const level = computed(() => aiFindingSeverity(props.finding.severity));
const url = computed(() =>
  props.finding.file
    ? locationUrl(props.linkBase, props.finding.file, props.finding.line)
    : null,
);
const facts = computed(() =>
  [
    weaknessText(props.finding),
    props.finding.confidence && `confidence ${props.finding.confidence}`,
    props.finding.also.length > 0 &&
      `reported ${props.finding.also.length + 1} times`,
  ]
    .filter(Boolean)
    .join(" · "),
);

// A false positive needs a statement, so it is asked for before saving.
const asking = ref(false);
const statement = ref("");
const saving = ref(false);
const problem = ref<string | null>(null);
const chosen = computed(() =>
  asking.value ? FindingReviewState.FALSE_POSITIVE : props.finding.review_state,
);

// Clicking the current state again keeps it.
function choose(value: unknown): void {
  const state = OPTIONS.find((o) => o.value === value)?.value;
  if (!state || saving.value) return;
  problem.value = null;
  if (state === FindingReviewState.FALSE_POSITIVE) {
    statement.value =
      props.finding.verdict === "refuted" && props.finding.verifier_summary
        ? `Refuted by the verifier: ${verdictReason(props.finding.verifier_summary)}`
        : "";
    asking.value = true;
    return;
  }
  asking.value = false;
  if (state !== props.finding.review_state) void save({ state });
}

function saveFalsePositive(): void {
  const note = statement.value.trim();
  if (!note) {
    problem.value = "Say why this is a false positive.";
    return;
  }
  void save({ state: FindingReviewState.FALSE_POSITIVE, note });
}

function cancel(): void {
  asking.value = false;
  problem.value = null;
}

async function save(data: NewFindingReview): Promise<void> {
  if (saving.value) return;
  saving.value = true;
  problem.value = null;
  try {
    await repository.reviewFinding({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scanId,
      finding: props.finding.key,
      data,
      handleBusinessErrors: true,
    });
    asking.value = false;
    successToast(
      `${props.finding.key} saved as ${REVIEW_STATE_LABELS[data.state]}`,
    );
    emit("reviewed", data.state);
  } catch (err) {
    problem.value =
      err instanceof BusinessLogicError
        ? err.error_message
        : "The review could not be saved.";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div
    class="grid gap-x-4 gap-y-2 text-sm @2xl:grid-cols-[7.5rem_minmax(0,1fr)]"
  >
    <div class="flex items-center gap-2 self-start">
      <SeverityBadge v-if="level" :level="level" />
      <span class="font-mono text-muted-foreground">{{
        props.finding.key
      }}</span>
    </div>
    <div class="flex min-w-0 flex-col gap-1 wrap-anywhere">
      <p>
        <RouterLink
          :to="{
            name: 'aiScanFinding',
            params: {
              projectId: props.projectId,
              scanId: props.scanId,
              findingKey: props.finding.key,
            },
          }"
          class="font-medium text-foreground-strong underline underline-offset-4 hover:no-underline"
          >{{ props.finding.summary ?? "(no summary)" }}</RouterLink
        >
        <span
          v-if="props.finding.is_new"
          class="ml-2 rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-subtle-foreground"
          >New</span
        >
      </p>
      <p v-if="props.finding.verifier_summary" class="max-w-prose">
        <span class="font-medium">Verifier:</span>
        {{ verdictReason(props.finding.verifier_summary) }}
      </p>
      <p v-if="props.finding.file" class="font-mono text-xs">
        <a
          v-if="url"
          :href="url"
          target="_blank"
          rel="noopener noreferrer"
          class="text-muted-foreground underline underline-offset-4 hover:no-underline"
          >{{ locationText(props.finding.file, props.finding.line) }}</a
        >
        <span v-else class="text-muted-foreground">{{
          locationText(props.finding.file, props.finding.line)
        }}</span>
      </p>
      <p
        v-if="facts"
        class="text-xs text-muted-foreground first-letter:uppercase"
      >
        {{ facts }}
      </p>
      <p
        v-if="props.finding.citation_flags.length > 0"
        class="flex items-start gap-1 text-xs text-warning"
      >
        <TriangleAlert aria-hidden="true" class="mt-0.5 size-3 shrink-0" />
        {{ flaggedQuotes(props.finding.citation_flags.length) }}
      </p>

      <!-- An accepted risk has an end date and needs an admin: it changes on the finding's page, as Fixed does. -->
      <p
        v-if="props.finding.review_state === FindingReviewState.ACCEPTED_RISK"
        class="mt-2 font-medium"
      >
        Accepted risk<template v-if="props.finding.review_expires_on">
          until
          {{ formatShortDate(props.finding.review_expires_on) }}</template
        >
      </p>
      <p
        v-else-if="props.finding.review_state === FindingReviewState.FIXED"
        class="mt-2 font-medium"
      >
        Fixed
      </p>
      <ToggleGroup
        v-else
        type="single"
        variant="outline"
        size="sm"
        class="mt-2"
        :aria-label="`Review of ${props.finding.key}`"
        :disabled="saving"
        :model-value="chosen"
        @update:model-value="choose"
      >
        <ToggleGroupItem
          v-for="o in OPTIONS"
          :key="o.value"
          :value="o.value"
          class="@max-2xl:px-2 @max-2xl:text-xs data-[state=on]:bg-foreground-strong data-[state=on]:text-background"
        >
          {{ o.label }}
        </ToggleGroupItem>
      </ToggleGroup>
      <p
        v-if="props.finding.found_again && props.finding.carried_from_scan_on"
        class="flex items-start gap-1 text-xs text-warning"
      >
        <TriangleAlert aria-hidden="true" class="mt-0.5 size-3 shrink-0" />
        Found again: marked fixed in the scan of
        {{ formatShortDate(props.finding.carried_from_scan_on) }}
      </p>
      <p
        v-else-if="props.finding.carried_from_scan_on"
        class="text-xs text-muted-foreground"
      >
        Reviewed in the scan of
        {{ formatShortDate(props.finding.carried_from_scan_on) }}
      </p>

      <form
        v-if="asking"
        class="mt-2 flex max-w-prose flex-col gap-2"
        novalidate
        @submit.prevent="saveFalsePositive"
      >
        <Label :for="`${id}-statement`"
          >Why is {{ props.finding.key }} a false positive?</Label
        >
        <Textarea
          :id="`${id}-statement`"
          v-model="statement"
          maxlength="2000"
          rows="3"
          class="text-sm"
        />
        <div class="flex gap-2">
          <Button type="submit" size="sm" :disabled="saving">
            Save as false positive
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="saving"
            @click="cancel"
          >
            Cancel
          </Button>
        </div>
      </form>
      <p v-if="problem" role="alert" class="text-danger">{{ problem }}</p>
    </div>
  </div>
</template>
