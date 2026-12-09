<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, useId } from "vue";

import { SeverityBadge } from "@/base_components/page";
import { Label } from "@/shadcn/ui/label";
import { Textarea } from "@/shadcn/ui/textarea";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import { sliceTitleOf, whyEvidence } from "../checkpoint-answer";
import { aiFindingSeverity } from "../finding-display";

import ExplanationText from "./ExplanationText.vue";

type View = AiScanCheckpoint["view"];

// One checkpoint item or queued hypothesis: severity, summary and slice, with its reasoning and note opened in place.
const props = defineProps<{
  view: Pick<View, "items" | "slices">;
  item: View["items"][number];
  canAnswer: boolean;
  caption?: string | undefined;
}>();
const open = defineModel<boolean>("open", { required: true });
const note = defineModel<string>("note", { required: true });

const id = useId();
const severity = computed(() => aiFindingSeverity(props.item.severity ?? null));
const explanation = computed(() => whyEvidence(props.item.why).explanation);

// A note reaches later probes; after the findings checkpoint there are none.
const takesNotes = computed(
  () => props.canAnswer && props.item.type !== "finding",
);

// The items this one was said to repeat, by name.
const related = computed(() => {
  const ids = (props.item.overlap ?? []).map((o) => o.replace(/^[=~] /, ""));
  return props.view.items.filter((i) => ids.includes(i.id));
});
</script>

<template>
  <div>
    <!-- Wide: severity, text, button in a line. Narrow: the text gets its own line. -->
    <div
      class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 @2xl:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
    >
      <div class="flex items-center gap-2 text-sm">
        <SeverityBadge v-if="severity" :level="severity" />
        <span class="font-mono text-muted-foreground">{{ props.item.id }}</span>
      </div>
      <div
        class="col-span-2 row-start-2 min-w-0 text-sm @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1"
      >
        <button
          type="button"
          class="flex items-start gap-1 text-left text-foreground-strong wrap-anywhere hover:underline"
          :aria-expanded="open"
          @click="open = !open"
        >
          <ChevronRight
            class="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform"
            :class="{ 'rotate-90': open }"
            aria-hidden="true"
          />
          <span class="min-w-0">{{
            props.item.summary || "(no summary)"
          }}</span>
        </button>
        <div v-if="$slots['about']" class="pl-5">
          <slot name="about" />
        </div>
        <p v-else class="pl-5 text-muted-foreground wrap-anywhere">
          {{ sliceTitleOf(props.view, props.item.slice) }}
        </p>
        <p
          v-if="props.caption"
          class="pl-5 text-muted-foreground first-letter:uppercase"
        >
          {{ props.caption }}
        </p>
      </div>
      <div class="col-start-2 row-start-1 @2xl:col-start-3">
        <slot name="action" />
      </div>
    </div>
    <div v-if="$slots['decision']" class="mt-3 pl-5 @2xl:ml-34">
      <slot name="decision" />
    </div>
    <div v-if="open" class="mt-3 flex flex-col gap-3 pl-5 text-sm @2xl:ml-34">
      <ExplanationText v-if="explanation" :text="explanation" />
      <p v-if="props.item.focus" class="text-muted-foreground">
        Attack type {{ props.item.focus
        }}<template v-if="props.item.confidence"
          >, confidence {{ props.item.confidence }}</template
        >
      </p>
      <div v-if="related.length > 0">
        <p class="font-medium">Looks similar to</p>
        <ul>
          <li v-for="r in related" :key="r.id">
            <span class="font-mono text-muted-foreground">{{ r.id }}</span>
            {{ r.summary }}
          </li>
        </ul>
      </div>
      <slot name="more" />
      <div v-if="takesNotes" class="flex flex-col gap-1">
        <Label :for="`${id}-note`"
          >Note for the scan on {{ props.item.id }}</Label
        >
        <Textarea
          :id="`${id}-note`"
          v-model="note"
          placeholder="The model reads this when it investigates"
          rows="2"
          class="max-w-prose text-sm"
        />
      </div>
    </div>
  </div>
</template>
