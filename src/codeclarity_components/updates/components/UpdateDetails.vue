<script setup lang="ts">
import { computed } from "vue";

import { Badge } from "@/shadcn/ui/badge";
import { formatShortDate } from "@/utils/dateUtils";

import {
  type AvailableUpdate,
  UpdateEcosystem,
  UpdateRowKind,
  UpdateTargetKindLabels,
  VersionJump,
} from "../updates.entity";

import UpdateChanges from "./UpdateChanges.vue";
import UpdateImpact from "./UpdateImpact.vue";
import UpdateProjects from "./UpdateProjects.vue";

// Everything about one update, as the side sheet or a phone row's expansion shows it.
const props = withDefaults(
  defineProps<{ row: AvailableUpdate; headingLevel?: 3 | 4 }>(),
  { headingLevel: 3 },
);

const heading = computed(() => `h${props.headingLevel}`);
const member = computed(() => props.row.members[0]!);
const isGroup = computed(() => props.row.kind === UpdateRowKind.Group);
const JUMP_ORDER = [VersionJump.Patch, VersionJump.Minor, VersionJump.Major];
// The largest jump across the row's members.
const jump = computed(
  () =>
    JUMP_ORDER[
      Math.max(...props.row.members.map((m) => JUMP_ORDER.indexOf(m.jump)))
    ]!,
);

const JUMP_LABELS: Record<VersionJump, string> = {
  [VersionJump.Major]: "Major",
  [VersionJump.Minor]: "Minor",
  [VersionJump.Patch]: "Patch",
};
const ECOSYSTEM_LABELS: Record<UpdateEcosystem, string> = {
  [UpdateEcosystem.Npm]: "npm",
  [UpdateEcosystem.Packagist]: "Packagist",
};

// In the too new list the eligibility date is still ahead.
const waiting = computed(() => Date.parse(props.row.eligible_on) > Date.now());
const projectCount = computed(() =>
  props.row.project_count === 1
    ? "1 project"
    : `${props.row.project_count} projects`,
);
const doneCount = computed(
  () => `${props.row.done_count} of ${props.row.total_count} projects done`,
);
const staleCount = computed(() => {
  const count = props.row.projects.filter((p) => p.stale).length;
  if (count === 0) return null;
  return count === 1 ? "1 stale project" : `${count} stale projects`;
});
</script>

<template>
  <div class="flex flex-col gap-5">
    <section aria-label="Changes" class="flex flex-col gap-2">
      <component :is="heading" class="text-sm font-medium">Changes</component>
      <UpdateChanges :row="row" />
    </section>

    <section aria-label="Impact" class="flex flex-col gap-2">
      <component :is="heading" class="text-sm font-medium">Impact</component>
      <UpdateImpact :row="row" />
    </section>

    <section aria-label="Details" class="flex flex-col gap-2">
      <component :is="heading" class="text-sm font-medium">Details</component>
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge v-if="isGroup" variant="secondary">Update group</Badge>
        <Badge variant="secondary">{{
          UpdateTargetKindLabels[row.target_kind]
        }}</Badge>
        <Badge variant="outline">{{
          ECOSYSTEM_LABELS[member.ecosystem]
        }}</Badge>
        <Badge variant="outline">{{ JUMP_LABELS[jump] }}</Badge>
      </div>
      <p class="text-xs text-muted-foreground">
        {{ waiting ? "Eligible on" : "Eligible since" }}
        {{ formatShortDate(row.eligible_on) }} in {{ projectCount }}
      </p>
      <p v-if="row.too_new_note" class="text-xs text-muted-foreground">
        {{ row.too_new_note.version }} eligible on
        {{ formatShortDate(row.too_new_note.eligible_on) }}
      </p>
      <p class="text-xs text-muted-foreground">
        {{ doneCount }}<span v-if="staleCount">, {{ staleCount }}</span>
      </p>
    </section>

    <section aria-label="Projects and commands" class="flex flex-col gap-2">
      <component :is="heading" class="text-sm font-medium"
        >Projects and commands</component
      >
      <UpdateProjects :row="row" :heading-level="headingLevel === 3 ? 4 : 5" />
    </section>
  </div>
</template>
