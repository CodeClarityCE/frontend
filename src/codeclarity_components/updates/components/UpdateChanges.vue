<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";

import CopyCommand from "@/base_components/ui/CopyCommand.vue";

import { type AvailableUpdate, SourceChangesBasis } from "../updates.entity";

// What changed in each member: changelog, source changes and published changes.
defineProps<{ row: AvailableUpdate }>();

const basisTitles: Record<SourceChangesBasis, string> = {
  [SourceChangesBasis.Commits]:
    "Between the commits the versions were published from",
  [SourceChangesBasis.Tags]: "Between the versions' tags",
};

const linkClass =
  "inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
</script>

<template>
  <ul aria-label="Members' changes" class="flex flex-col gap-2 text-sm">
    <li
      v-for="member in row.members"
      :key="member.package"
      class="flex flex-col gap-1"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="break-all">
          {{ member.package }} {{ member.resolved_versions.join(", ") }} to
          <span class="font-medium">{{ member.target_version }}</span>
        </span>
        <a
          v-if="member.changelog_url"
          :href="member.changelog_url"
          target="_blank"
          rel="noopener noreferrer"
          :class="linkClass"
        >
          <span class="sr-only">{{ member.package }}</span>
          Changelog
          <ExternalLink aria-hidden="true" class="size-3" />
        </a>
        <span v-else class="text-xs text-muted-foreground">No changelog</span>
        <a
          v-if="member.source_changes"
          :href="member.source_changes.url"
          :title="basisTitles[member.source_changes.built_from]"
          target="_blank"
          rel="noopener noreferrer"
          :class="linkClass"
        >
          <span class="sr-only">{{ member.package }}</span>
          Compare source
          <ExternalLink aria-hidden="true" class="size-3" />
        </a>
      </div>
      <div
        v-if="member.published_changes_command"
        role="group"
        :aria-label="`${member.package} diff published package`"
        class="flex flex-col gap-0.5"
      >
        <span aria-hidden="true" class="text-xs text-muted-foreground"
          >Diff published package</span
        >
        <CopyCommand
          :command="member.published_changes_command"
          :label="`${member.package} diff published package`"
        />
      </div>
    </li>
  </ul>
</template>
