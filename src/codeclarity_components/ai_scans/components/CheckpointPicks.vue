<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, nextTick, ref, useId } from "vue";

import { Button } from "@/shadcn/ui/button";
import { Input } from "@/shadcn/ui/input";
import { Label } from "@/shadcn/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { SEVERITY_LABELS, SEVERITY_LEVELS } from "@/utils/severity";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import {
  type Choices,
  leftOut,
  pickGroups,
  sliceTitleOf,
} from "../checkpoint-answer";
import { aiFindingSeverity } from "../finding-display";

import CheckpointItem from "./CheckpointItem.vue";

type View = AiScanCheckpoint["view"];
type Item = View["items"][number];
type GroupKey = keyof ReturnType<typeof pickGroups>;

// The triage checkpoint as a pick list: what will be investigated, then everything left out.
const props = defineProps<{ view: View; canAnswer: boolean }>();
const choices = defineModel<Choices>("choices", { required: true });
const notes = defineModel<Record<string, string>>("notes", { required: true });
const emit = defineEmits<{ explained: [] }>();

const id = useId();
const GROUPS: { key: GroupKey; title: string; about: string }[] = [
  {
    key: "investigate",
    title: "Will be investigated",
    about: "The scan looks for proof of exactly these.",
  },
  {
    key: "open",
    title: "Not picked",
    about: "Less likely, or past the number of hypotheses the scan takes.",
  },
  {
    key: "skip",
    title: "Suggested to skip",
    about: "Each looks like the same issue as one that was picked.",
  },
];
const opened = ref<Record<GroupKey, boolean>>({
  investigate: true,
  open: false,
  skip: false,
});

const search = ref("");
const severity = ref("");
const filtering = computed(
  () => search.value.trim() !== "" || severity.value !== "",
);
const severities = computed(() =>
  SEVERITY_LEVELS.filter((l) =>
    props.view.items.some((i) => aiFindingSeverity(i.severity ?? null) === l),
  ),
);

function matches(item: Item): boolean {
  if (
    severity.value !== "" &&
    aiFindingSeverity(item.severity ?? null) !== severity.value
  ) {
    return false;
  }
  const text = [
    item.id,
    item.summary,
    sliceTitleOf(props.view, item.slice),
    item.focus ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return text.includes(search.value.trim().toLowerCase());
}

const groups = computed(() => {
  const all = pickGroups(props.view, choices.value);
  return GROUPS.map((g) => {
    const shown = all[g.key].filter(matches);
    const total = all[g.key].length;
    return {
      ...g,
      shown,
      count: filtering.value ? `${shown.length} of ${total}` : `${total}`,
      // A filter opens every group, so no match stays hidden.
      open: filtering.value || opened.value[g.key],
    };
  }).filter((g) => g.key === "investigate" || g.count !== "0");
});

const expanded = ref(new Set<string>());
function toggle(item: Item): void {
  const next = new Set(expanded.value);
  if (next.has(item.id)) next.delete(item.id);
  else {
    next.add(item.id);
    emit("explained");
  }
  expanded.value = next;
}

// The row leaves its group, so focus goes to the group's heading, not the page, where Enter applies.
async function choose(item: Item, group: GroupKey): Promise<void> {
  choices.value = {
    ...choices.value,
    [item.id]: group === "investigate" ? leftOut(item) : "accept",
  };
  await nextTick();
  const heading =
    document.getElementById(`${id}-${group}`) ??
    document.getElementById(`${id}-investigate`);
  heading?.focus({ preventScroll: true });
}

function setNote(item: Item, text: string): void {
  notes.value = { ...notes.value, [item.id]: text };
}
</script>

<template>
  <div class="@container flex flex-col gap-4">
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex min-w-48 flex-1 flex-col gap-1 @lg:max-w-sm">
        <Label :for="`${id}-search`">Search</Label>
        <Input
          :id="`${id}-search`"
          v-model="search"
          type="search"
          placeholder="Summary, slice or id"
          class="h-8 text-sm"
        />
      </div>
      <div class="flex flex-col gap-1">
        <Label :for="`${id}-severity`">Severity (estimated)</Label>
        <NativeSelect
          :id="`${id}-severity`"
          v-model="severity"
          class="h-8 py-0 text-sm"
        >
          <NativeSelectOption value="">All</NativeSelectOption>
          <NativeSelectOption v-for="l in severities" :key="l" :value="l">
            {{ SEVERITY_LABELS[l] }}
          </NativeSelectOption>
        </NativeSelect>
      </div>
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
          :aria-expanded="g.open"
          :aria-disabled="filtering || undefined"
          @click="filtering || (opened[g.key] = !opened[g.key])"
        >
          <ChevronRight
            class="size-4 shrink-0 transition-transform"
            :class="{ 'rotate-90': g.open }"
            aria-hidden="true"
          />
          {{ g.title }} ({{ g.count }})
        </button>
      </h4>
      <template v-if="g.open">
        <p class="px-3 pb-2 text-sm text-muted-foreground">{{ g.about }}</p>
        <p
          v-if="g.shown.length === 0"
          class="border-t p-3 text-sm text-muted-foreground"
        >
          {{ filtering ? "No match in this group." : "Nothing picked yet." }}
        </p>
        <ul v-else :aria-label="g.title" class="divide-y border-t">
          <li v-for="item in g.shown" :key="item.id" class="p-3">
            <CheckpointItem
              :view="props.view"
              :item="item"
              :can-answer="props.canAnswer"
              :caption="g.key === 'skip' ? item.suggestion?.rule : undefined"
              :open="expanded.has(item.id)"
              :note="notes[item.id] ?? ''"
              @update:open="toggle(item)"
              @update:note="(text) => setNote(item, text)"
            >
              <template #action>
                <Button
                  v-if="props.canAnswer"
                  variant="outline"
                  size="sm"
                  :aria-label="`${g.key === 'investigate' ? 'Skip' : 'Investigate'} ${item.id}`"
                  @click="choose(item, g.key)"
                >
                  {{ g.key === "investigate" ? "Skip" : "Investigate" }}
                </Button>
              </template>
            </CheckpointItem>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>
