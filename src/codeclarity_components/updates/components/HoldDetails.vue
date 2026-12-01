<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";
import { computed } from "vue";

import { formatShortDate } from "@/utils/dateUtils";

import { majorLine } from "../major-line";
import { HoldBoundKind, type UpdateHold } from "../updates.entity";

// Who placed a hold, when, why, where and until what.
const props = defineProps<{ hold: UpdateHold }>();

const scope = computed(() =>
  props.hold.project_name
    ? `In ${props.hold.project_name}`
    : "In every project",
);

const bound = computed(() => {
  switch (props.hold.bound_kind) {
    case HoldBoundKind.Major:
      return `Until a version after the ${majorLine(props.hold.held_version)} line is published`;
    case HoldBoundKind.Date:
      return `Until ${formatShortDate(props.hold.bound_date)}`;
    default:
      return `Until a version after ${props.hold.held_version} is published`;
  }
});
</script>

<template>
  <div
    class="flex flex-col gap-1 rounded-card border bg-muted/40 p-3 text-sm"
    aria-label="Hold"
    role="group"
  >
    <p class="break-words">{{ hold.reason }}</p>
    <p class="text-xs text-muted-foreground">
      {{ scope }}. {{ bound }}. Placed by
      {{ hold.created_by_name ?? "a deleted user" }} on
      {{ formatShortDate(hold.created_on) }}.
    </p>
    <a
      v-if="hold.external_url"
      :href="hold.external_url"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex w-fit items-center gap-1 text-xs break-all underline"
    >
      {{ hold.external_url }}
      <ExternalLink aria-hidden="true" class="size-3" />
    </a>
  </div>
</template>
