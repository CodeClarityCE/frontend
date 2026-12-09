<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import { isOrgAdmin } from "@/codeclarity_components/organizations/organization.entity";
import { Button } from "@/shadcn/ui/button";
import { Input } from "@/shadcn/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Textarea } from "@/shadcn/ui/textarea";
import { useUserStore } from "@/stores/user";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { successToast } from "@/utils/toasts";

import {
  type FindingDetail,
  type FindingReview,
  FindingReviewState,
  type FindingRow,
  type NewFindingReview,
  REVIEW_STATE_LABELS,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";

// Sets the finding's review state; the API checks the same rules and roles.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scanId: string;
  finding: FindingDetail;
  // The next finding without a review, if any.
  next: FindingRow | null;
}>();
const emit = defineEmits<{ reviewed: [] }>();

const repository = new AiScansRepository();
const userStore = useUserStore();
const state = ref<FindingReviewState>(props.finding.review_state);
const note = ref("");
const expiresOn = ref("");
const problem = ref<string | null>(null);
const saving = ref(false);
watch(
  () => props.finding.review_state,
  (current) => (state.value = current),
);

const STATES = Object.values(FindingReviewState);
const isAdmin = computed(() => isOrgAdmin(userStore.getDefaultOrg?.role));
const needsStatement = computed(
  () =>
    state.value === FindingReviewState.FALSE_POSITIVE ||
    state.value === FindingReviewState.ACCEPTED_RISK,
);
const needsExpiry = computed(
  () => state.value === FindingReviewState.ACCEPTED_RISK,
);
// Fixed takes an optional note, such as the commit or pull request that fixed it.
const takesNote = computed(
  () => needsStatement.value || state.value === FindingReviewState.FIXED,
);

// Why the form cannot be sent, in the words shown under it.
function formProblem(): string | null {
  if (state.value === FindingReviewState.FALSE_POSITIVE && !note.value.trim())
    return "Say why this is a false positive.";
  if (state.value === FindingReviewState.ACCEPTED_RISK) {
    if (!note.value.trim()) return "Say why the risk is accepted.";
    if (!expiresOn.value) return "Pick when the accepted risk ends.";
  }
  return null;
}

async function save(): Promise<void> {
  problem.value = formProblem();
  if (problem.value || saving.value) return;
  const data: NewFindingReview = { state: state.value };
  if (takesNote.value && note.value.trim()) data.note = note.value.trim();
  if (needsExpiry.value) data.expires_on = expiresOn.value;
  saving.value = true;
  try {
    await repository.reviewFinding({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scanId,
      finding: props.finding.key,
      data,
      handleBusinessErrors: true,
    });
    note.value = "";
    expiresOn.value = "";
    successToast("Review saved");
    emit("reviewed");
  } catch (err) {
    problem.value =
      err instanceof BusinessLogicError
        ? err.error_message
        : "The review could not be saved.";
  } finally {
    saving.value = false;
  }
}

function historyLine(review: FindingReview): string {
  const label = REVIEW_STATE_LABELS[review.state];
  if (review.source === "found_again" && review.carried_from_scan_on)
    return `Found again by this scan after being marked fixed in the scan of ${formatShortDate(review.carried_from_scan_on)}`;
  if (review.source === "carry_over" && review.carried_from_scan_on)
    return `${label}. Reviewed in the scan of ${formatShortDate(review.carried_from_scan_on)}`;
  if (review.source === "expiry")
    return `${label} when the accepted risk ended`;
  if (review.source === "checkpoint")
    return `${label} at the findings checkpoint${review.author ? ` by ${review.author.name}` : ""}`;
  return review.author ? `${label} by ${review.author.name}` : label;
}
</script>

<template>
  <section
    aria-labelledby="finding-review-heading"
    class="flex flex-col gap-4 rounded-card border p-4"
  >
    <h2 id="finding-review-heading" class="text-lg font-semibold">Review</h2>
    <p class="text-sm">
      Currently {{ REVIEW_STATE_LABELS[props.finding.review_state] }}
      <template v-if="props.finding.review_expires_on">
        until {{ formatShortDate(props.finding.review_expires_on) }}
      </template>
    </p>
    <p
      v-if="props.finding.found_again && props.finding.carried_from_scan_on"
      class="text-sm text-warning"
    >
      Marked fixed in the scan of
      {{ formatShortDate(props.finding.carried_from_scan_on) }}, and found again
      by this scan. Check whether the fix was undone or incomplete.
    </p>
    <p v-else-if="props.finding.carried_from_scan_on" class="text-sm">
      Reviewed in the scan of
      {{ formatShortDate(props.finding.carried_from_scan_on) }}; you can change
      it.
    </p>
    <form class="flex flex-col gap-3" novalidate @submit.prevent="save">
      <div class="flex flex-col gap-1">
        <label for="finding-review-state" class="text-sm font-medium"
          >Review state</label
        >
        <NativeSelect id="finding-review-state" v-model="state">
          <NativeSelectOption
            v-for="option in STATES"
            :key="option"
            :value="option"
            :disabled="option === FindingReviewState.ACCEPTED_RISK && !isAdmin"
          >
            {{ REVIEW_STATE_LABELS[option] }}
          </NativeSelectOption>
        </NativeSelect>
        <p v-if="!isAdmin" class="text-xs text-muted-foreground">
          Accepted risk needs an organisation admin.
        </p>
      </div>
      <div v-if="takesNote" class="flex flex-col gap-1">
        <label for="finding-review-note" class="text-sm font-medium">{{
          needsStatement ? "Statement" : "Note (optional)"
        }}</label>
        <p
          v-if="!needsStatement"
          id="finding-review-note-hint"
          class="text-xs text-muted-foreground"
        >
          Such as the commit or pull request that fixed it.
        </p>
        <Textarea
          id="finding-review-note"
          v-model="note"
          maxlength="2000"
          :aria-describedby="
            needsStatement ? undefined : 'finding-review-note-hint'
          "
        />
      </div>
      <div v-if="needsExpiry" class="flex flex-col gap-1">
        <label for="finding-review-expiry" class="text-sm font-medium"
          >Expires on</label
        >
        <Input id="finding-review-expiry" v-model="expiresOn" type="date" />
      </div>
      <p v-if="problem" role="alert" class="text-sm text-danger">
        {{ problem }}
      </p>
      <Button type="submit" class="w-fit" :disabled="saving">
        Save review
      </Button>
    </form>
    <p v-if="props.next" class="text-sm">
      Next to review:
      <RouterLink
        :to="{
          name: 'aiScanFinding',
          params: {
            projectId: props.projectId,
            scanId: props.scanId,
            findingKey: props.next.key,
          },
        }"
        class="font-medium underline underline-offset-4 wrap-anywhere hover:no-underline"
        >{{ props.next.key }} {{ props.next.summary }}</RouterLink
      >
    </p>

    <template v-if="props.finding.reviews.length > 0">
      <h3 id="finding-review-history" class="text-sm font-semibold">History</h3>
      <ul aria-label="Review history" class="flex flex-col gap-2 text-sm">
        <li
          v-for="review in props.finding.reviews"
          :key="review.id"
          class="border-l-2 pl-3"
        >
          <p>
            {{ historyLine(review) }}
            <span class="text-muted-foreground">
              on {{ formatShortDate(review.created_on, { time: true }) }}
            </span>
          </p>
          <p v-if="review.note" class="text-muted-foreground">
            {{ review.note }}
          </p>
          <p v-if="review.expires_on" class="text-muted-foreground">
            Until {{ formatShortDate(review.expires_on) }}
          </p>
        </li>
      </ul>
    </template>
  </section>
</template>
