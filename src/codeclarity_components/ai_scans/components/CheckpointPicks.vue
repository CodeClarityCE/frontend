<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, nextTick, ref, useId } from "vue";

import { SeverityBadge } from "@/base_components/page";
import { Button } from "@/shadcn/ui/button";
import { Input } from "@/shadcn/ui/input";
import { Label } from "@/shadcn/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Textarea } from "@/shadcn/ui/textarea";
import { SEVERITY_LABELS, SEVERITY_LEVELS } from "@/utils/severity";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import {
  type Choices,
  leftOut,
  pickGroups,
  whyEvidence,
} from "../checkpoint-answer";
import { aiFindingSeverity } from "../finding-display";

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

const sliceTitle = (item: Item): string =>
  (props.view.slices ?? []).find((s) => s.id === item.slice)?.title ?? "";

function matches(item: Item): boolean {
  if (
    severity.value !== "" &&
    aiFindingSeverity(item.severity ?? null) !== severity.value
  ) {
    return false;
  }
  const text = [item.id, item.summary, sliceTitle(item), item.focus ?? ""]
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

const explanation = (item: Item): string | null =>
  whyEvidence(item.why).explanation;

// The hypotheses this one was said to repeat, by name.
function related(item: Item): Item[] {
  const ids = (item.overlap ?? []).map((o) => o.replace(/^[=~] /, ""));
  return props.view.items.filter((i) => ids.includes(i.id));
}

function setNote(item: Item, text: string | number): void {
  notes.value = { ...notes.value, [item.id]: String(text) };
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
            <!-- Wide: severity, text, button in a line. Narrow: the text gets its own line. -->
            <div
              class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 @2xl:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
            >
              <div class="flex items-center gap-2 text-sm">
                <SeverityBadge
                  v-if="aiFindingSeverity(item.severity ?? null)"
                  :level="aiFindingSeverity(item.severity ?? null)!"
                />
                <span class="font-mono text-muted-foreground">{{
                  item.id
                }}</span>
              </div>
              <div
                class="col-span-2 row-start-2 min-w-0 text-sm @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1"
              >
                <button
                  type="button"
                  class="flex items-start gap-1 text-left text-foreground-strong wrap-anywhere hover:underline"
                  :aria-expanded="expanded.has(item.id)"
                  @click="toggle(item)"
                >
                  <ChevronRight
                    class="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform"
                    :class="{ 'rotate-90': expanded.has(item.id) }"
                    aria-hidden="true"
                  />
                  <span class="min-w-0">{{
                    item.summary || "(no summary)"
                  }}</span>
                </button>
                <p class="pl-5 text-muted-foreground wrap-anywhere">
                  {{ sliceTitle(item) }}
                </p>
                <p
                  v-if="g.key === 'skip' && item.suggestion"
                  class="pl-5 text-muted-foreground first-letter:uppercase"
                >
                  {{ item.suggestion.rule }}
                </p>
              </div>
              <Button
                v-if="props.canAnswer"
                variant="outline"
                size="sm"
                class="col-start-2 row-start-1 @2xl:col-start-3"
                :aria-label="`${g.key === 'investigate' ? 'Skip' : 'Investigate'} ${item.id}`"
                @click="choose(item, g.key)"
              >
                {{ g.key === "investigate" ? "Skip" : "Investigate" }}
              </Button>
            </div>
            <div
              v-if="expanded.has(item.id)"
              class="mt-3 flex flex-col gap-3 text-sm pl-5 @2xl:ml-34"
            >
              <p
                v-if="explanation(item)"
                class="max-w-prose leading-relaxed wrap-anywhere"
              >
                {{ explanation(item) }}
              </p>
              <p class="text-muted-foreground">
                Attack type {{ item.focus ?? "unknown"
                }}<template v-if="item.confidence"
                  >, confidence {{ item.confidence }}</template
                >
              </p>
              <div v-if="related(item).length > 0">
                <p class="font-medium">Looks similar to</p>
                <ul>
                  <li v-for="r in related(item)" :key="r.id">
                    <span class="font-mono text-muted-foreground">{{
                      r.id
                    }}</span>
                    {{ r.summary }}
                  </li>
                </ul>
              </div>
              <div v-if="props.canAnswer" class="flex flex-col gap-1">
                <Label :for="`${id}-note-${item.id}`"
                  >Note for the scan on {{ item.id }}</Label
                >
                <Textarea
                  :id="`${id}-note-${item.id}`"
                  :model-value="notes[item.id] ?? ''"
                  placeholder="The model reads this when it investigates"
                  rows="2"
                  class="max-w-prose text-sm"
                  @update:model-value="(text) => setNote(item, text)"
                />
              </div>
            </div>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>
