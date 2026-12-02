<script setup lang="ts">
import { computed } from "vue";

import CopyCommand from "@/base_components/ui/CopyCommand.vue";
import { Badge } from "@/shadcn/ui/badge";

import {
  type AvailableUpdate,
  type AvailableUpdateWorkspace,
  UpdateChangeLabels,
  UpdateRowKind,
} from "../updates.entity";

// Each project of a row with the command each of its workspaces runs.
const props = withDefaults(
  defineProps<{ row: AvailableUpdate; headingLevel?: 4 | 5 }>(),
  { headingLevel: 4 },
);

const heading = computed(() => `h${props.headingLevel}`);
const isGroup = computed(() => props.row.kind === UpdateRowKind.Group);

const isRoot = (ws: AvailableUpdateWorkspace): boolean =>
  ws.workspace === "." || ws.workspace === "";

// Names the copy button: "Copy lodash in web packages/ui command".
const copyLabel = (project: string, ws: AvailableUpdateWorkspace): string =>
  `${ws.package} in ${project}${isRoot(ws) ? "" : ` ${ws.workspace}`}`;
</script>

<template>
  <ul aria-label="Projects" class="flex flex-col gap-4">
    <li
      v-for="project in row.projects"
      :key="project.project_id"
      class="flex flex-col gap-2 rounded-card border p-3"
    >
      <div class="flex flex-wrap items-center gap-1.5">
        <component :is="heading" class="text-sm font-medium break-all">
          {{ project.project_name }}
        </component>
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
            <Badge variant="outline">{{ UpdateChangeLabels[ws.change] }}</Badge>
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
</template>
