<script setup lang="ts">
import { ExternalLink, TriangleAlert } from "@lucide/vue";
import { computed } from "vue";

import type { FindingDetail } from "../ai-scan.entity";
import { locationUrl } from "../finding-display";

// Quoted source lines under their location, with a link to the code when there is one.
const props = defineProps<{
  citation: FindingDetail["citations"][number];
  linkBase: string | null;
  open: boolean;
}>();

const where = computed(
  () =>
    `${props.citation.file}:${props.citation.start_line}-${props.citation.end_line}`,
);
const url = computed(() =>
  locationUrl(props.linkBase, props.citation.file, props.citation.start_line),
);
</script>

<template>
  <details :open="props.open">
    <summary
      class="cursor-pointer font-mono text-xs break-all text-muted-foreground hover:text-foreground"
    >
      {{ where }}
      <span
        v-if="props.citation.flag"
        class="inline-flex items-center gap-1 font-sans text-warning"
      >
        <TriangleAlert aria-hidden="true" class="size-3 shrink-0" />
        This quote does not match the cited lines
      </span>
    </summary>
    <pre
      tabindex="0"
      class="mt-1 overflow-x-auto rounded-control bg-muted p-3 text-xs"
    ><code><span
      v-for="(text, offset) in props.citation.lines"
      :key="offset"
      class="block"
    ><span class="mr-3 inline-block w-8 select-none text-right text-muted-foreground">{{ props.citation.start_line + offset }}</span>{{ text }}</span></code></pre>
    <a
      v-if="url && !props.citation.flag"
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="`Open in the repository: ${where}`"
      class="mt-1 inline-flex items-center gap-1 text-xs underline underline-offset-4 hover:no-underline"
    >
      Open in the repository
      <ExternalLink aria-hidden="true" class="size-3" />
    </a>
  </details>
</template>
