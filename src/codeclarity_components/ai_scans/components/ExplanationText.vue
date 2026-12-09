<script setup lang="ts">
import { computed } from "vue";

import { explanationBlocks } from "../explanation-text";

// A model's explanation in short paragraphs and lists, with code and file references set apart.
const props = defineProps<{ text: string }>();
const blocks = computed(() => explanationBlocks(props.text));

const SPAN_CLASSES = {
  text: undefined,
  code: "rounded-sm bg-muted px-1 font-mono text-xs",
  file: "font-mono text-xs text-muted-foreground",
} as const;
</script>

<template>
  <div class="flex max-w-prose flex-col gap-3 text-sm leading-relaxed">
    <component
      :is="b.kind === 'list' ? 'ol' : 'div'"
      v-for="(b, i) in blocks"
      :key="i"
      :class="
        b.kind === 'list' ? 'flex list-decimal flex-col gap-2 pl-5' : undefined
      "
    >
      <component
        :is="b.kind === 'list' ? 'li' : 'p'"
        v-for="(item, j) in b.items"
        :key="j"
        class="wrap-anywhere"
      >
        <component
          :is="s.kind === 'text' ? 'span' : 'code'"
          v-for="(s, k) in item"
          :key="k"
          :class="SPAN_CLASSES[s.kind]"
          >{{ s.text }}</component
        >
      </component>
    </component>
  </div>
</template>
