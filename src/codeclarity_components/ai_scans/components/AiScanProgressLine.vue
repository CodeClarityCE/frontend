<script setup lang="ts">
import { computed } from "vue";

import type { AiScan } from "../ai-scan.entity";
import { progressLine } from "../ai-scan-live";

// The progress line: elapsed, time waiting for people, hypotheses, pass, estimate and cost.
const props = defineProps<{ scan: AiScan }>();

// Each poll brings a new scan object, which also moves the elapsed time on.
const parts = computed(() => progressLine(props.scan, new Date()));
</script>

<template>
  <ul
    v-if="parts.length > 0"
    aria-label="Progress"
    class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"
  >
    <li v-for="part in parts" :key="part">{{ part }}</li>
  </ul>
</template>
