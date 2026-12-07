<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, ref, useId } from "vue";

import { Label } from "@/shadcn/ui/label";
import { RadioGroup, RadioGroupItem } from "@/shadcn/ui/radio-group";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import {
  type Choices,
  ITERATION_OPTIONS,
  iterationItems,
} from "../checkpoint-answer";

import CheckpointItem from "./CheckpointItem.vue";

// The iteration checkpoint: the hypothesis to decide on, with the rest of the queue folded below.
const props = defineProps<{
  view: AiScanCheckpoint["view"];
  canAnswer: boolean;
}>();
const choices = defineModel<Choices>("choices", { required: true });
const notes = defineModel<Record<string, string>>("notes", { required: true });
const emit = defineEmits<{ explained: [] }>();

const id = useId();
const items = computed(() => iterationItems(props.view));
const groups = computed(() =>
  [
    { key: "found", title: "Found so far", items: items.value.found },
    { key: "next", title: "Up next", items: items.value.next },
  ].filter((g) => g.items.length > 0),
);
const openGroups = ref<Record<string, boolean>>({});

// The hypothesis in question starts open; only what a person opens counts as explained.
const open = ref<Record<string, boolean>>(
  items.value.current ? { [items.value.current.id]: true } : {},
);
function setOpen(item: string, value: boolean): void {
  open.value = { ...open.value, [item]: value };
  if (value) emit("explained");
}
function setNote(item: string, text: string): void {
  notes.value = { ...notes.value, [item]: text };
}
function choose(item: string, action: unknown): void {
  choices.value = { ...choices.value, [item]: String(action) };
}
</script>

<template>
  <div class="@container flex flex-col gap-4">
    <div v-if="items.current" class="rounded-card border p-3">
      <CheckpointItem
        :view="props.view"
        :item="items.current"
        :can-answer="props.canAnswer"
        :open="open[items.current.id] ?? false"
        :note="notes[items.current.id] ?? ''"
        @update:open="(v) => setOpen(items.current!.id, v)"
        @update:note="(t) => setNote(items.current!.id, t)"
      >
        <template v-if="props.canAnswer" #decision>
          <RadioGroup
            :model-value="choices[items.current.id] ?? ''"
            :aria-label="`Decision for ${items.current.id}`"
            @update:model-value="(v) => choose(items.current!.id, v)"
          >
            <div
              v-for="o in ITERATION_OPTIONS"
              :key="o.value"
              class="flex items-center gap-2"
            >
              <RadioGroupItem :id="`${id}-${o.value}`" :value="o.value" />
              <Label :for="`${id}-${o.value}`" class="font-normal">{{
                o.label
              }}</Label>
            </div>
          </RadioGroup>
        </template>
      </CheckpointItem>
    </div>

    <section
      v-for="g in groups"
      :key="g.key"
      :aria-labelledby="`${id}-${g.key}`"
      class="rounded-card border"
    >
      <h4>
        <button
          :id="`${id}-${g.key}`"
          type="button"
          class="flex w-full items-center gap-2 rounded-card p-3 text-left font-medium text-foreground-strong hover:bg-muted/40"
          :aria-expanded="openGroups[g.key] ?? false"
          @click="openGroups[g.key] = !openGroups[g.key]"
        >
          <ChevronRight
            class="size-4 shrink-0 transition-transform"
            :class="{ 'rotate-90': openGroups[g.key] }"
            aria-hidden="true"
          />
          {{ g.title }} ({{ g.items.length }})
        </button>
      </h4>
      <ul
        v-if="openGroups[g.key]"
        :aria-label="g.title"
        class="divide-y border-t"
      >
        <li v-for="item in g.items" :key="item.id" class="p-3">
          <CheckpointItem
            :view="props.view"
            :item="item"
            :can-answer="props.canAnswer"
            :open="open[item.id] ?? false"
            :note="notes[item.id] ?? ''"
            @update:open="(v) => setOpen(item.id, v)"
            @update:note="(t) => setNote(item.id, t)"
          />
        </li>
      </ul>
    </section>
  </div>
</template>
