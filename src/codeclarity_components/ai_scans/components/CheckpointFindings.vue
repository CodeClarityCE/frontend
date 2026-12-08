<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";
import { computed, ref, useId } from "vue";

import { Button } from "@/shadcn/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/shadcn/ui/toggle-group";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import {
  type Choices,
  FINDING_OPTIONS,
  findingGroups,
  whyEvidence,
} from "../checkpoint-answer";

import CheckpointItem from "./CheckpointItem.vue";

type View = AiScanCheckpoint["view"];
type Item = View["items"][number];

// The findings checkpoint: findings by the verifier's verdict, each with its reason and a review to give.
const props = defineProps<{ view: View; canAnswer: boolean }>();
const choices = defineModel<Choices>("choices", { required: true });
const emit = defineEmits<{ explained: []; code: [item: Item] }>();

const id = useId();
const groups = computed(() => {
  const by = findingGroups(props.view);
  return [
    {
      key: "confirmed",
      title: "Confirmed by the verifier",
      about: "A separate check of the code agreed that these are real.",
      items: by.confirmed,
    },
    {
      key: "refuted",
      title: "Refuted by the verifier",
      about: "A separate check of the code found that these do not hold.",
      items: by.refuted,
    },
    {
      key: "unverified",
      title: "Not verified",
      about: "These have no verdict, so read them before you decide.",
      items: by.unverified,
    },
  ]
    .filter((g) => g.items.length > 0)
    .map((g) => ({
      ...g,
      rows: g.items.map((item) => ({ item, why: whyEvidence(item.why) })),
    }));
});

const opened = ref<Record<string, boolean>>({});
function setOpen(item: Item, open: boolean): void {
  opened.value[item.id] = open;
  if (open) emit("explained");
}

// Clicking the chosen option again keeps it.
function choose(item: Item, value: unknown): void {
  if (typeof value !== "string" || value === "") return;
  choices.value = { ...choices.value, [item.id]: value };
}

const flagText = (n: number): string =>
  n === 1
    ? "One quote does not match its cited lines, so the scan suggests no decision"
    : `${n} quotes do not match their cited lines, so the scan suggests no decision`;
</script>

<template>
  <div class="@container flex flex-col gap-4">
    <section
      v-for="g in groups"
      :key="g.key"
      :aria-labelledby="`${id}-${g.key}`"
      class="rounded-card border"
    >
      <div class="p-3">
        <h4 :id="`${id}-${g.key}`" class="font-medium text-foreground-strong">
          {{ g.title }} ({{ g.items.length }})
        </h4>
        <p class="text-sm text-muted-foreground">{{ g.about }}</p>
      </div>
      <ul :aria-label="g.title" class="divide-y border-t">
        <li v-for="{ item, why } in g.rows" :key="item.id" class="p-3">
          <CheckpointItem
            note=""
            :view="props.view"
            :item="item"
            :can-answer="props.canAnswer"
            :open="opened[item.id] ?? false"
            @update:open="(open) => setOpen(item, open)"
          >
            <template #about>
              <p v-if="why.verdict" class="mt-1 max-w-prose wrap-anywhere">
                <span class="font-medium">Verifier:</span> {{ why.verdict }}
              </p>
              <p class="mt-1 text-xs text-muted-foreground wrap-anywhere">
                <span class="font-mono">{{ item.location }}</span>
                <template v-if="item.also && item.also.length > 0">
                  · reported {{ item.also.length + 1 }} times
                </template>
              </p>
              <p
                v-if="why.flagged > 0 && !item.suggestion"
                class="mt-1 flex items-start gap-1 text-xs text-warning"
              >
                <TriangleAlert
                  aria-hidden="true"
                  class="mt-0.5 size-3 shrink-0"
                />
                {{ flagText(why.flagged) }}
              </p>
            </template>
            <template v-if="props.canAnswer" #decision>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                class="@max-2xl:-ml-5"
                :aria-label="`Review of ${item.id}`"
                :model-value="choices[item.id] ?? 'none'"
                @update:model-value="(v) => choose(item, v)"
              >
                <ToggleGroupItem
                  v-for="o in FINDING_OPTIONS"
                  :key="o.value"
                  :value="o.value"
                  class="@max-2xl:px-2 @max-2xl:text-xs data-[state=on]:bg-foreground-strong data-[state=on]:text-background"
                >
                  {{ o.label }}
                </ToggleGroupItem>
              </ToggleGroup>
            </template>
            <template #more>
              <p
                v-if="item.also && item.also.length > 0"
                class="text-muted-foreground"
              >
                Also reported as {{ item.also.join(", ") }}
              </p>
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  :aria-label="`See the code of ${item.id}`"
                  @click="emit('code', item)"
                >
                  See the code
                </Button>
              </div>
            </template>
          </CheckpointItem>
        </li>
      </ul>
    </section>
  </div>
</template>
