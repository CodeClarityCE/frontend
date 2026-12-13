<script setup lang="ts">
import { Check } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";

import { type AiScan, AiScanStatus } from "../ai-scan.entity";
import { SCAN_STEPS, scanStep, stepDetail } from "../ai-scan-steps";

// Where an active scan is: the steps done, the current one and those to come.
const props = defineProps<{ scan: AiScan }>();

const route = useRoute();
const current = computed(() => scanStep(props.scan));
const detail = computed(() => stepDetail(props.scan));
const waiting = computed(
  () => props.scan.status === AiScanStatus.WAITING_FOR_USER,
);
const steps = computed(() =>
  SCAN_STEPS.map((step, i) => {
    const number = i + 1;
    let state: "done" | "current" | "next" = "next";
    if (number < current.value) state = "done";
    else if (number === current.value) state = "current";
    return { ...step, number, state };
  }),
);
const STATE_WORDS = { done: "done", current: "in progress", next: "to come" };
</script>

<template>
  <div class="@container">
    <ol
      aria-label="Scan steps"
      class="flex flex-col gap-3 rounded-card border p-4 text-sm @3xl:flex-row @3xl:gap-4"
    >
      <li
        v-for="step in steps"
        :key="step.number"
        class="flex min-w-0 gap-3 @3xl:flex-1 @3xl:flex-col @3xl:gap-2"
        :aria-current="step.state === 'current' ? 'step' : undefined"
      >
        <div class="flex items-center gap-3 self-start @3xl:self-stretch">
          <span
            aria-hidden="true"
            class="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            :class="{
              'bg-success-subtle text-success': step.state === 'done',
              'bg-foreground-strong text-background':
                step.state === 'current' && !waiting,
              'bg-warning-subtle text-warning ring-2 ring-warning':
                step.state === 'current' && waiting,
              'border text-muted-foreground': step.state === 'next',
            }"
          >
            <Check v-if="step.state === 'done'" class="size-4" />
            <template v-else>{{ step.number }}</template>
          </span>
          <span
            v-if="step.number < steps.length"
            aria-hidden="true"
            class="hidden h-0.5 flex-1 rounded-full @3xl:block"
            :class="step.state === 'done' ? 'bg-success' : 'bg-border'"
          />
        </div>
        <div class="min-w-0 pt-1 wrap-anywhere @3xl:pt-0">
          <p
            :class="
              step.state === 'current'
                ? 'font-semibold text-foreground-strong'
                : 'text-muted-foreground'
            "
          >
            {{ step.title
            }}<span class="sr-only">, {{ STATE_WORDS[step.state] }}</span>
          </p>
          <!-- A phone shows what the current step does only. -->
          <p
            class="text-xs text-muted-foreground"
            :class="{ 'hidden @3xl:block': step.state !== 'current' }"
          >
            {{ step.about }}
          </p>
          <template v-if="step.state === 'current'">
            <RouterLink
              v-if="waiting"
              :to="{ query: { ...route.query, tab: 'live' } }"
              replace
              class="font-medium text-warning underline underline-offset-4 hover:no-underline"
              >Waiting for an answer</RouterLink
            >
            <p v-else-if="detail" class="font-medium">{{ detail }}</p>
          </template>
        </div>
      </li>
    </ol>
  </div>
</template>
