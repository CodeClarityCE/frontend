<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";

import type { AvailableUpdate } from "../updates.entity";

// What changed in each member: its changelog link.
defineProps<{ row: AvailableUpdate }>();
</script>

<template>
  <ul aria-label="Members' changes" class="flex flex-col gap-1.5 text-sm">
    <li
      v-for="member in row.members"
      :key="member.package"
      class="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <span class="break-all">
        {{ member.package }} {{ member.resolved_versions.join(", ") }} to
        <span class="font-medium">{{ member.target_version }}</span>
      </span>
      <a
        v-if="member.changelog_url"
        :href="member.changelog_url"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <span class="sr-only">{{ member.package }}</span>
        Changelog
        <ExternalLink aria-hidden="true" class="size-3" />
      </a>
      <span v-else class="text-xs text-muted-foreground">No changelog</span>
    </li>
  </ul>
</template>
