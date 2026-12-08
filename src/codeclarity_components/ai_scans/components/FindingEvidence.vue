<script setup lang="ts">
import type { FindingDetail } from "../ai-scan.entity";
import { locationText, locationUrl } from "../finding-display";

import ExplanationText from "./ExplanationText.vue";
import FindingQuote from "./FindingQuote.vue";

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
  <section
    v-if="props.explanation"
    :aria-labelledby="`${props.idPrefix}-explanation-heading`"
    class="flex flex-col gap-2"
  >
    <h2
      :id="`${props.idPrefix}-explanation-heading`"
      class="text-lg font-semibold"
    >
      Explanation
    </h2>
    <ExplanationText :text="props.explanation" />
  </section>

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
    <FindingQuote
      v-for="(citation, index) in props.citations"
      :key="index"
      :citation="citation"
      :link-base="props.linkBase"
      :open="!props.foldQuotes"
    />
  </section>
</template>
