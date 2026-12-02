<script setup lang="ts">
import { computed, useId } from "vue";

import {
  type AvailableUpdate,
  rowName,
  UpdateRowKind,
} from "../updates.entity";

import UpdateDetails from "./UpdateDetails.vue";
import UpdateFixesLink from "./UpdateFixesLink.vue";
import UpdateImpactBadge from "./UpdateImpactBadge.vue";

// One collapsed update: enough to take it, hold it or open its details.
// Inline, the details expand under the row instead of opening the side sheet.
const props = defineProps<{
  row: AvailableUpdate;
  inline: boolean;
  expanded: boolean;
}>();
const emit = defineEmits<{ select: [] }>();

const detailsId = useId();
const member = computed(() => props.row.members[0]!);
const isGroup = computed(() => props.row.kind === UpdateRowKind.Group);
const projectCount = computed(() =>
  props.row.project_count === 1
    ? "1 project"
    : `${props.row.project_count} projects`,
);

// A click anywhere on the row selects it, except on its links, buttons and selected text.
function onRowClick(event: MouseEvent): void {
  const target = event.target as HTMLElement;
  if (target.closest("a, button, input, select, textarea")) return;
  if (window.getSelection()?.toString()) return;
  emit("select");
}
</script>

<template>
  <li
    class="-mx-4 flex cursor-pointer flex-col gap-3 px-4 py-3 transition-colors hover:bg-muted/40 motion-reduce:transition-none"
    @click="onRowClick"
  >
    <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex min-w-0 items-center gap-2">
          <span
            v-if="row.is_new"
            role="img"
            aria-label="New since your last visit"
            title="New since your last visit"
            class="size-2 shrink-0 rounded-full bg-primary"
          />
          <h3 class="min-w-0 font-medium break-all">
            <button
              type="button"
              :data-update-row="row.key"
              :aria-expanded="inline ? expanded : undefined"
              :aria-controls="inline && expanded ? detailsId : undefined"
              :aria-haspopup="inline ? undefined : 'dialog'"
              class="cursor-pointer rounded-sm text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              @click="emit('select')"
            >
              {{ rowName(row) }}
            </button>
          </h3>
        </div>
        <ul
          v-if="isGroup"
          aria-label="Members"
          class="flex flex-col gap-0.5 text-sm break-all text-muted-foreground"
        >
          <li
            v-for="m in row.members"
            :key="`${m.package}@${m.target_version}`"
          >
            {{ m.package }} {{ m.resolved_versions.join(", ") }} to
            <span class="font-medium text-foreground">{{
              m.target_version
            }}</span>
          </li>
        </ul>
        <p v-else class="text-sm break-all text-muted-foreground">
          {{ member.resolved_versions.join(", ") }} to
          <span class="font-medium text-foreground">{{
            member.target_version
          }}</span>
        </p>
      </div>
      <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <UpdateImpactBadge :level="row.impact" />
        <span class="text-xs text-muted-foreground">{{ projectCount }}</span>
        <UpdateFixesLink :row="row" />
        <slot name="actions" />
      </div>
    </div>
    <slot />
    <UpdateDetails
      v-if="inline && expanded"
      :id="detailsId"
      :row="row"
      :heading-level="4"
      class="cursor-auto border-t pt-4"
      @click.stop
    />
  </li>
</template>
