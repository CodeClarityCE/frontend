<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { computed, ref } from "vue";

import CopyCommand from "@/base_components/ui/CopyCommand.vue";
import { Badge } from "@/shadcn/ui/badge";
import { Button } from "@/shadcn/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shadcn/ui/collapsible";
import { formatShortDate } from "@/utils/dateUtils";

import {
  type AvailableUpdate,
  type AvailableUpdateWorkspace,
  rowName,
  UpdateChangeLabels,
  UpdateEcosystem,
  UpdateRowKind,
  UpdateTargetKindLabels,
  VersionJump,
} from "../updates.entity";

import UpdateImpact from "./UpdateImpact.vue";

// One available update: its package or update group and target, and per project the command each workspace runs.
const props = defineProps<{ row: AvailableUpdate }>();

const open = ref(false);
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

const isRoot = (ws: AvailableUpdateWorkspace): boolean =>
  ws.workspace === "." || ws.workspace === "";

// Names the copy button: "Copy lodash in web packages/ui command".
const copyLabel = (project: string, ws: AvailableUpdateWorkspace): string =>
  `${ws.package} in ${project}${isRoot(ws) ? "" : ` ${ws.workspace}`}`;

// In the too new list the eligibility date is still ahead.
const waiting = computed(() => Date.parse(props.row.eligible_on) > Date.now());
const doneCount = computed(
  () => `${props.row.done_count} of ${props.row.total_count} projects done`,
);
const staleCount = computed(() => {
  const count = props.row.projects.filter((p) => p.stale).length;
  if (count === 0) return null;
  return count === 1 ? "1 stale project" : `${count} stale projects`;
});

const projectCount = computed(() =>
  props.row.project_count === 1
    ? "1 project"
    : `${props.row.project_count} projects`,
);
</script>

<template>
  <li class="py-4">
    <Collapsible v-model:open="open" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-1.5">
          <h3 class="font-medium break-all">{{ rowName(row) }}</h3>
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
          <div class="flex flex-wrap items-center gap-1.5">
            <Badge v-if="row.is_new">New</Badge>
            <Badge v-if="isGroup" variant="secondary">Update group</Badge>
            <Badge variant="secondary">{{
              UpdateTargetKindLabels[row.target_kind]
            }}</Badge>
            <Badge variant="outline">{{ JUMP_LABELS[jump] }}</Badge>
            <Badge variant="outline">{{
              ECOSYSTEM_LABELS[member.ecosystem]
            }}</Badge>
            <span class="text-xs text-muted-foreground">
              {{ waiting ? "Eligible on" : "Eligible since" }}
              {{ formatShortDate(row.eligible_on) }} in {{ projectCount }}
            </span>
          </div>
          <p v-if="row.too_new_note" class="text-xs text-muted-foreground">
            {{ row.too_new_note.version }} eligible on
            {{ formatShortDate(row.too_new_note.eligible_on) }}
          </p>
          <p class="text-xs text-muted-foreground">
            {{ doneCount }}<span v-if="staleCount">, {{ staleCount }}</span>
          </p>
          <UpdateImpact :row="row" />
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <slot name="actions" />
          <CollapsibleTrigger as-child>
            <Button variant="outline" size="sm" class="shrink-0">
              Projects and commands
              <ChevronDown
                aria-hidden="true"
                class="transition-transform motion-reduce:transition-none"
                :class="{ 'rotate-180': open }"
              />
            </Button>
          </CollapsibleTrigger>
        </div>
      </div>
      <slot />
      <CollapsibleContent>
        <ul aria-label="Projects" class="flex flex-col gap-4">
          <li
            v-for="project in row.projects"
            :key="project.project_id"
            class="flex flex-col gap-2 rounded-card border p-3"
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <h4 class="text-sm font-medium break-all">
                {{ project.project_name }}
              </h4>
              <Badge
                v-if="project.stale"
                variant="outline"
                title="Its current analysis is older than the freshness threshold, so its versions may be out of date"
                >Stale</Badge
              >
            </div>
            <ul aria-label="Workspaces" class="flex flex-col gap-3">
              <li
                v-for="ws in project.workspaces"
                :key="`${ws.workspace}:${ws.package}`"
                class="flex flex-col gap-1.5"
              >
                <div class="flex flex-wrap items-center gap-1.5 text-sm">
                  <span class="break-all"
                    >{{ isGroup ? `${ws.package} in ` : ""
                    }}{{ isRoot(ws) ? "Root workspace" : ws.workspace }}</span
                  >
                  <span class="text-xs text-muted-foreground">
                    {{ ws.resolved_version
                    }}{{ ws.constraint ? `, declared ${ws.constraint}` : "" }}
                  </span>
                  <Badge variant="outline">{{
                    UpdateChangeLabels[ws.change]
                  }}</Badge>
                  <Badge v-if="ws.dev" variant="secondary">Dev</Badge>
                </div>
                <CopyCommand
                  v-if="ws.command"
                  :command="ws.command"
                  :label="copyLabel(project.project_name, ws)"
                />
                <p v-else class="text-xs text-muted-foreground">
                  No command: the analysis names no package manager we know.
                </p>
              </li>
            </ul>
          </li>
        </ul>
      </CollapsibleContent>
    </Collapsible>
  </li>
</template>
