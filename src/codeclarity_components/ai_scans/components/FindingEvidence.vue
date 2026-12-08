<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";

import type { FindingDetail } from "../ai-scan.entity";
import { locationText, locationUrl } from "../finding-display";

import ExplanationText from "./ExplanationText.vue";

// A finding's explanation, source to sink and citations: on the finding page and in a checkpoint's why sheet.
const props = defineProps<{
  explanation: string | null;
  sourceToSink: FindingDetail["source_to_sink"];
  citations: FindingDetail["citations"];
  linkBase: string | null;
  // Keeps heading ids unique on the page.
  idPrefix: string;
  // Shows each quote as its location until it is opened.
  foldQuotes?: boolean;
}>();

function link(file: string, line: number | null): string | null {
  return locationUrl(props.linkBase, file, line);
}
</script>

<template>
  <ExplanationText v-if="props.explanation" :text="props.explanation" />

  <section
    v-if="props.sourceToSink.length > 0"
    :aria-labelledby="`${props.idPrefix}-steps-heading`"
    class="flex flex-col gap-2"
  >
    <h2 :id="`${props.idPrefix}-steps-heading`" class="text-lg font-semibold">
      Source to sink
    </h2>
    <ol
      aria-label="Source to sink"
      class="flex list-decimal flex-col gap-1 pl-6 text-sm"
    >
      <li v-for="(step, index) in props.sourceToSink" :key="index">
        <a
          v-if="link(step.file, step.line)"
          :href="link(step.file, step.line) ?? undefined"
          target="_blank"
          rel="noopener noreferrer"
          class="break-all font-mono underline underline-offset-4 hover:no-underline"
          >{{ locationText(step.file, step.line) }}</a
        >
        <span v-else class="break-all font-mono">{{
          locationText(step.file, step.line)
        }}</span>
        <span v-if="step.note" class="wrap-anywhere">{{
          " " + step.note
        }}</span>
      </li>
    </ol>
  </section>

  <section
    v-if="props.citations.length > 0"
    :aria-labelledby="`${props.idPrefix}-citations-heading`"
    class="flex flex-col gap-3"
  >
    <h2
      :id="`${props.idPrefix}-citations-heading`"
      class="text-lg font-semibold"
    >
      Citations
    </h2>
    <details
      v-for="(citation, index) in props.citations"
      :key="index"
      :open="!props.foldQuotes"
    >
      <summary
        class="cursor-pointer font-mono text-xs break-all text-muted-foreground hover:text-foreground"
      >
        {{ citation.file }}:{{ citation.start_line }}-{{ citation.end_line }}
        <span
          v-if="citation.flag"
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
        v-for="(text, offset) in citation.lines"
        :key="offset"
        class="block"
      ><span class="mr-3 inline-block w-8 select-none text-right text-muted-foreground">{{ citation.start_line + offset }}</span>{{ text }}</span></code></pre>
    </details>
  </section>
</template>
