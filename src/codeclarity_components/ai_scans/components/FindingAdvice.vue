<script setup lang="ts">
import { computed } from "vue";

import type { FindingAdvice } from "../ai-scan.entity";

import ExplanationText from "./ExplanationText.vue";

// What a developer needs to act on a confirmed finding, as the verifier wrote it.
const props = defineProps<{ advice: FindingAdvice }>();

const parts = computed(() =>
  [
    { title: "Who can attack", text: props.advice.attacker },
    { title: "Impact", text: props.advice.impact },
    { title: "Suggested fix", text: props.advice.fix },
    { title: "Test to add", text: props.advice.test },
  ].flatMap((p) => (p.text ? [{ title: p.title, text: p.text }] : [])),
);
</script>

<template>
  <section
    aria-labelledby="finding-advice-heading"
    class="flex flex-col gap-4 rounded-card border p-4"
  >
    <div>
      <h2 id="finding-advice-heading" class="text-lg font-semibold">
        What to do
      </h2>
      <p class="text-sm text-muted-foreground">
        Written by the model from the code it read. Nothing was run, so check
        the fix before you use it.
      </p>
    </div>
    <div v-for="p in parts" :key="p.title" class="flex flex-col gap-1">
      <h3 class="text-sm font-semibold">{{ p.title }}</h3>
      <ExplanationText :text="p.text" />
    </div>
  </section>
</template>
