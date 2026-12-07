<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { computed, ref } from "vue";

import { Button } from "@/shadcn/ui/button";
import { Kbd } from "@/shadcn/ui/kbd";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shadcn/ui/table";
import { Textarea } from "@/shadcn/ui/textarea";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { fromInteractive } from "@/utils/interactive-target";
import { logger } from "@/utils/logger";
import { errorToast } from "@/utils/toasts";

import type {
  AiScanCheckpoint,
  AiScanDetail,
  CheckpointKind,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";
import {
  type AnswerRow,
  answerRows,
  buildDecision,
  type Choices,
  type HypothesisInput,
  investigated,
  isPickList,
  startingChoices,
  type Steering,
  steeringProblem,
  takesNote,
} from "../checkpoint-answer";

import CheckpointHypothesisForm from "./CheckpointHypothesisForm.vue";
import CheckpointIteration from "./CheckpointIteration.vue";
import CheckpointPicks from "./CheckpointPicks.vue";
import CheckpointWhySheet from "./CheckpointWhySheet.vue";

type Item = AiScanCheckpoint["view"]["items"][number];

// A waiting checkpoint and the Apply bar: a pick list at triage, one hypothesis at iteration, else a table.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScanDetail;
  checkpoint: AiScanCheckpoint;
  canAnswer: boolean;
}>();
const emit = defineEmits<{
  // done: the answer was stored; taken: someone answered first; inactive: the scan stopped waiting.
  settled: [outcome: "done" | "taken" | "inactive"];
}>();

const repository = new AiScansRepository();
const view = computed(() => props.checkpoint.view);
const rows = computed(() => answerRows(view.value));
const choices = ref<Choices>(startingChoices(props.checkpoint.view));

// Free text: hypotheses added at triage, a redirect at iteration, guidance notes by item id.
const blankHypothesis = (sliceId: string): HypothesisInput => ({
  sliceId,
  attackFocus: "",
  reason: "",
});
const slices = computed(() => view.value.slices ?? []);
const added = ref<HypothesisInput[]>([]);
const draft = ref(blankHypothesis(slices.value[0]?.id ?? ""));
const redirect = ref(blankHypothesis(""));
const notes = ref<Record<string, string>>({});
const openNotes = ref(new Set<string>());
const steering = computed<Steering>(() => ({
  added: added.value,
  redirect: redirect.value,
  notes: notes.value,
}));
const problem = computed(() =>
  steeringProblem(view.value, choices.value, steering.value),
);

function addHypothesis(): void {
  added.value = [...added.value, draft.value];
  draft.value = blankHypothesis(draft.value.sliceId);
}
function removeAdded(index: number): void {
  added.value = added.value.filter((_, i) => i !== index);
}
function openNote(id: string): void {
  openNotes.value = new Set(openNotes.value).add(id);
}
const sliceTitle = (id: string): string =>
  slices.value.find((s) => s.id === id)?.title ?? id;

// The iterated hypothesis, when its select is set to redirect.
const redirecting = computed(() => {
  const v = view.value;
  if (v.kind !== "iteration" || !v.hypothesis) return null;
  if (choices.value[v.hypothesis] !== "redirect") return null;
  return v.items.find((i) => i.id === v.hypothesis) ?? null;
});

// What the button does: a pick list counts what is investigated, a table its decisions.
const picking = computed(() => isPickList(view.value));
const picks = computed(() =>
  investigated(view.value, choices.value, steering.value),
);
const ITERATION_LABELS: Record<string, (id: string) => string> = {
  continue: (id) => `Investigate ${id}`,
  stop: (id) => `Skip ${id}`,
  redirect: () => "Investigate this instead",
  "stop-all": () => "Skip all that are left",
};
const applyLabel = computed(() => {
  if (picking.value) {
    return picks.value === 1
      ? "Investigate this one"
      : `Investigate these ${picks.value}`;
  }
  if (view.value.kind === "iteration") {
    const label = ITERATION_LABELS[choices.value[view.value.hypothesis ?? ""]!];
    if (label) return label(view.value.hypothesis ?? "");
  }
  const n = decisionCount.value;
  return `Apply ${n} ${n === 1 ? "decision" : "decisions"}`;
});
const tooMany = computed(() => {
  const cap = props.scan.progress?.hypothesesCap;
  return picking.value && cap !== undefined && picks.value > cap
    ? `More than the usual ${cap}, so the scan takes longer`
    : null;
});

const decisionCount = computed(
  () =>
    Object.keys(choices.value).length +
    added.value.length +
    Object.values(notes.value).filter((n) => n.trim() !== "").length,
);

// Decision time runs from first shown; each why sheet opened is counted.
const shownAt = performance.now();
const whyCount = ref(0);
const whyItem = ref<Item | null>(null);
function openWhy(item: Item): void {
  whyCount.value++;
  whyItem.value = item;
}

const PAGE_SIZE = 20;
const page = ref(0);
const pageCount = computed(() =>
  Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)),
);
const pageRows = computed(() =>
  rows.value.slice(page.value * PAGE_SIZE, (page.value + 1) * PAGE_SIZE),
);
const unfolded = ref(new Set<string>());
function toggleFold(id: string): void {
  const next = new Set(unfolded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  unfolded.value = next;
}
// The page's rows with each unfolded row's duplicates beneath it.
const shownRows = computed(() =>
  pageRows.value.flatMap((row) => [
    { row, duplicate: false },
    ...(unfolded.value.has(row.item.id)
      ? row.duplicates.map((d) => ({ row: d, duplicate: true }))
      : []),
  ]),
);

type Column = "exposure" | "severity" | "confidence" | "verdict" | "overlap";
const COLUMNS: Record<Exclude<CheckpointKind, "iteration">, Column[]> = {
  recon: ["exposure"],
  triage: ["severity", "confidence", "overlap"],
  findings: ["severity", "confidence", "verdict", "overlap"],
};
const COLUMN_LABELS: Record<Column, string> = {
  exposure: "Exposure",
  severity: "Severity (estimated)",
  confidence: "Confidence",
  verdict: "Verifier",
  overlap: "Overlap",
};
// Who can reach a slice, in words.
const EXPOSURE_LABELS: Record<string, string> = {
  "network-public": "Public",
  "network-login": "Signed-in users",
  internal: "Internal",
  "library-input": "Library input",
};
const columns = computed(() =>
  view.value.kind === "iteration" ? [] : COLUMNS[view.value.kind],
);

function cell(item: Item, column: Column): string {
  if (column === "overlap") return (item.overlap ?? []).join(", ");
  const value = item[column] ?? "";
  return column === "exposure" ? (EXPOSURE_LABELS[value] ?? value) : value;
}

// The path under a summary, split after each slash so it wraps between folders.
// A gap's summary already names its file.
function pathParts(item: Item): string[] {
  if (item.type === "gap") return [];
  const path = item.location ?? item.entryPoints ?? "";
  return path === "" ? [] : path.split(/(?<=\/)/);
}

const idText = (item: Item): string =>
  item.also && item.also.length > 0
    ? `${item.id}, also ${item.also.join(" ")}`
    : item.id;

const hasWhy = (item: Item): boolean =>
  !!item.why && Object.keys(item.why).length > 0;

// What applying does, per checkpoint kind.
const HEADERS: Record<Exclude<CheckpointKind, "iteration">, string> = {
  recon:
    "Recon checkpoint. The scan will look for vulnerabilities in the slices you keep.",
  triage:
    "Triage checkpoint. Applying sends the accepted hypotheses to iteration; the scan picks among the rest by its rules.",
  findings:
    "Findings checkpoint. Applying stores Confirmed and False positive reviews, then the scan finishes.",
};
const header = computed(() => {
  const v = view.value;
  if (picking.value) {
    return "Triage checkpoint. Choose which suspected vulnerabilities the scan investigates.";
  }
  if (v.kind !== "iteration") return HEADERS[v.kind];
  const passes = v.passMax ? `, up to ${v.passMax} passes,` : "";
  return `Iteration checkpoint. Should the scan investigate ${v.hypothesis ?? "this"}? It then works on it${passes} without asking again.`;
});

// What each id letter stands for, for the item types on this checkpoint.
const ID_MEANINGS: [type: string, meaning: string][] = [
  ["slice", "Each slice (S) is a part of your code the scan examines."],
  [
    "hypothesis",
    "Each hypothesis (H) is a suspected vulnerability in one slice.",
  ],
  ["finding", "Each finding (F) is a vulnerability the scan reports."],
  ["gap", "Coverage gaps (C) are files no slice includes."],
];
const idMeanings = computed(() =>
  ID_MEANINGS.filter(([type]) => view.value.items.some((i) => i.type === type))
    .map(([, meaning]) => meaning)
    .join(" "),
);

const applying = ref(false);
async function apply(): Promise<void> {
  if (!props.canAnswer || applying.value || problem.value) return;
  applying.value = true;
  try {
    await repository.answerCheckpoint({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      checkpointId: props.checkpoint.id,
      data: {
        decision: buildDecision(view.value, choices.value, steering.value),
        decision_ms: Math.round(performance.now() - shownAt),
        why_count: whyCount.value,
      },
      handleBusinessErrors: true,
    });
    emit("settled", "done");
  } catch (err) {
    const code = err instanceof BusinessLogicError ? err.error_code : null;
    if (code === APIErrors.CheckpointAlreadyAnswered) {
      emit("settled", "taken");
    } else if (code === APIErrors.AiScanNotActive) {
      errorToast("This scan is no longer waiting for an answer");
      emit("settled", "inactive");
    } else {
      logger.error("Could not answer the AI scan checkpoint", {
        component: "CheckpointAnswer",
        organizationId: props.orgId,
        projectId: props.projectId,
      });
      errorToast("Could not apply the decisions");
    }
  } finally {
    applying.value = false;
  }
}

// Enter applies, unless focus is in a field, on a link or button, or in a dialog.
useEventListener(document, "keydown", (event: KeyboardEvent) => {
  if (event.key !== "Enter" || event.defaultPrevented) return;
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (!props.canAnswer || whyItem.value !== null) return;
  if (fromInteractive(event, "controls")) return;
  if ((event.target as HTMLElement | null)?.closest("[role='dialog']")) return;
  event.preventDefault();
  void apply();
});

const rowKey = (r: AnswerRow): string => r.item.id;
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="text-sm">{{ header }}</p>
    <p v-if="idMeanings" class="text-sm text-muted-foreground">
      {{ idMeanings }}
    </p>
    <p v-if="!props.canAnswer" class="text-sm text-muted-foreground">
      A moderator or admin of the organization can answer it.
    </p>

    <CheckpointPicks
      v-if="picking"
      v-model:choices="choices"
      v-model:notes="notes"
      :view="view"
      :can-answer="props.canAnswer"
      @explained="whyCount++"
    />

    <CheckpointIteration
      v-else-if="view.kind === 'iteration'"
      v-model:choices="choices"
      v-model:notes="notes"
      :view="view"
      :can-answer="props.canAnswer"
      @explained="whyCount++"
    />

    <!-- Too narrow for columns, each row stacks: summary, then details, then the decision. -->
    <div v-else class="@container">
      <Table class="@max-3xl:block">
        <TableCaption class="sr-only">
          Items of the {{ view.kind }} checkpoint
        </TableCaption>
        <TableHeader class="@max-3xl:sr-only">
          <TableRow>
            <TableHead>Id</TableHead>
            <TableHead>Summary</TableHead>
            <TableHead v-for="c in columns" :key="c">
              {{ COLUMN_LABELS[c] }}
            </TableHead>
            <TableHead>Decision</TableHead>
            <TableHead><span class="sr-only">Why</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody class="@max-3xl:block">
          <TableRow
            v-for="{ row, duplicate } in shownRows"
            :key="rowKey(row)"
            class="@max-3xl:grid @max-3xl:grid-cols-[auto_minmax(0,1fr)_auto] @max-3xl:py-2"
            :class="duplicate ? 'bg-muted/40' : undefined"
          >
            <TableCell class="whitespace-nowrap py-3 align-top font-mono">
              <span :class="duplicate ? 'pl-4' : undefined">{{
                idText(row.item)
              }}</span>
            </TableCell>
            <TableCell class="w-full py-3 align-top @max-3xl:col-span-2">
              <span class="wrap-anywhere text-foreground-strong">{{
                row.item.summary || "(no summary)"
              }}</span>
              <div class="flex flex-wrap items-baseline gap-x-3">
                <span
                  v-if="pathParts(row.item).length > 0"
                  class="wrap-anywhere font-mono text-xs text-muted-foreground"
                >
                  <template v-for="(part, i) in pathParts(row.item)" :key="i"
                    >{{ part }}<wbr
                  /></template>
                </span>
                <Button
                  v-if="
                    props.canAnswer &&
                    takesNote(row.item) &&
                    !openNotes.has(row.item.id)
                  "
                  variant="link"
                  size="sm"
                  class="h-auto px-0 py-0"
                  :aria-label="`Add a note on ${row.item.id}`"
                  @click="openNote(row.item.id)"
                >
                  note
                </Button>
                <Button
                  v-if="row.duplicates.length > 0"
                  variant="link"
                  size="sm"
                  class="h-auto px-0 py-0"
                  :aria-expanded="unfolded.has(row.item.id)"
                  @click="toggleFold(row.item.id)"
                >
                  +{{ row.duplicates.length }} duplicates
                </Button>
              </div>
              <Textarea
                v-if="openNotes.has(row.item.id)"
                v-model="notes[row.item.id]"
                :aria-label="`Guidance note on ${row.item.id}`"
                placeholder="Later probes on this item get the note"
                rows="2"
                class="mt-1 text-sm"
              />
            </TableCell>
            <TableCell
              v-for="c in columns"
              :key="c"
              class="whitespace-nowrap py-3 align-top @max-3xl:col-span-2 @max-3xl:col-start-2 @max-3xl:py-0.5"
              :class="cell(row.item, c) === '' ? '@max-3xl:hidden' : undefined"
            >
              <span class="text-muted-foreground @3xl:hidden" aria-hidden="true"
                >{{ COLUMN_LABELS[c] }}:
              </span>
              {{ cell(row.item, c) }}
            </TableCell>
            <TableCell class="align-top @max-3xl:col-start-2">
              <div
                v-if="row.options.length > 0"
                class="flex w-max max-w-56 flex-col gap-1 @max-3xl:w-auto"
              >
                <NativeSelect
                  v-if="props.canAnswer"
                  v-model="choices[row.item.id]"
                  :aria-label="`Decision for ${row.item.id}`"
                  wrapper-class="w-full min-w-28"
                  class="h-8 text-sm"
                >
                  <NativeSelectOption
                    v-for="o in row.options"
                    :key="o.value"
                    :value="o.value"
                  >
                    {{ o.label }}
                  </NativeSelectOption>
                </NativeSelect>
                <span v-else>{{
                  row.options.find((o) => o.value === choices[row.item.id])
                    ?.label
                }}</span>
                <span v-if="row.caption" class="text-xs text-muted-foreground">
                  Suggested: {{ row.caption }}
                </span>
              </div>
              <span v-else class="whitespace-nowrap text-muted-foreground">
                Not in any slice
              </span>
            </TableCell>
            <TableCell class="align-top">
              <Button
                v-if="hasWhy(row.item)"
                variant="ghost"
                size="sm"
                :aria-label="`Why ${row.item.id}`"
                @click="openWhy(row.item)"
              >
                why
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <nav
      v-if="!picking && view.kind !== 'iteration' && pageCount > 1"
      aria-label="Checkpoint pages"
      class="flex items-center gap-2 text-sm"
    >
      <Button
        variant="outline"
        size="sm"
        :disabled="page === 0"
        @click="page--"
      >
        Previous
      </Button>
      <span>Page {{ page + 1 }} of {{ pageCount }}</span>
      <Button
        variant="outline"
        size="sm"
        :disabled="page + 1 >= pageCount"
        @click="page++"
      >
        Next
      </Button>
    </nav>

    <template v-if="props.canAnswer">
      <CheckpointHypothesisForm
        v-if="redirecting"
        v-model="redirect"
        :legend="`Instead of ${redirecting.id}`"
        :slices="slices"
        :catalog="view.catalog"
        :same-slice="`Same slice (${sliceTitle(redirecting.slice ?? '')})`"
      />
      <template v-if="view.kind === 'triage'">
        <ul
          v-if="added.length > 0"
          aria-label="Added hypotheses"
          class="flex flex-col gap-1 text-sm"
        >
          <li v-for="(a, i) in added" :key="i" class="flex items-center gap-2">
            <span
              >{{ a.attackFocus }} in {{ sliceTitle(a.sliceId) }}:
              {{ a.reason.trim() }}</span
            >
            <Button variant="ghost" size="sm" @click="removeAdded(i)">
              Remove
            </Button>
          </li>
        </ul>
        <CheckpointHypothesisForm
          v-model="draft"
          legend="Add a hypothesis"
          :slices="slices"
          :catalog="view.catalog"
          submit="Add hypothesis"
          @submit="addHypothesis"
        />
      </template>
    </template>

    <div
      v-if="props.canAnswer"
      class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-card border bg-background p-3 shadow-card"
    >
      <span class="text-sm text-muted-foreground max-sm:hidden">
        <Kbd>Enter</Kbd> applies
      </span>
      <div class="ml-auto flex flex-wrap items-center justify-end gap-3">
        <span v-if="problem" class="text-sm text-destructive">
          {{ problem }}
        </span>
        <span v-else-if="tooMany" class="text-sm text-muted-foreground">
          {{ tooMany }}
        </span>
        <Button :disabled="applying || problem !== null" @click="apply">
          {{ applyLabel }}
        </Button>
      </div>
    </div>

    <CheckpointWhySheet
      :item="whyItem"
      :link-base="props.scan.link_base"
      @close="whyItem = null"
    />
  </div>
</template>
