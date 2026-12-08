<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import { Button } from "@/shadcn/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shadcn/ui/collapsible";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast } from "@/utils/toasts";

import type { AiScan, AiScanHypothesis } from "../ai-scan.entity";
import { endedText, hypothesisQueue } from "../ai-scan-live";
import { AiScansRepository } from "../ai-scans.repository";

// The chosen hypotheses while the passes run: now, up next and done, with Skip and its undo.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScan;
  canSkip: boolean;
}>();

const repository = new AiScansRepository();
const hypotheses = ref<AiScanHypothesis[]>([]);
const failed = ref(false);
const queue = computed(() => hypothesisQueue(hypotheses.value));
const groups = computed(() =>
  [
    { key: "now", title: "Investigating now", items: queue.value.now },
    {
      key: "next",
      title: `Up next (${queue.value.next.length})`,
      items: queue.value.next,
    },
  ].filter((g) => g.items.length > 0),
);

// Only the newest read counts, so one sent before a skip cannot undo it on screen.
let reads = 0;
async function load(): Promise<void> {
  const read = ++reads;
  try {
    const rows = await repository.listHypotheses({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
    if (read !== reads) return;
    hypotheses.value = rows;
    failed.value = false;
  } catch {
    if (read !== reads) return;
    // A failed refresh keeps the last list.
    failed.value = hypotheses.value.length === 0;
  }
}
watch(() => props.scan, load, { immediate: true });

const saving = ref<string | null>(null);
async function skip(h: AiScanHypothesis, skipped: boolean): Promise<void> {
  if (saving.value) return;
  saving.value = h.key;
  try {
    await repository.skipHypothesis({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      key: h.key,
      skipped,
      handleBusinessErrors: true,
    });
  } catch (err) {
    const code = err instanceof BusinessLogicError ? err.error_code : null;
    if (
      code === APIErrors.AiScanHypothesisNotQueued ||
      code === APIErrors.AiScanNotActive
    ) {
      errorToast(`The scan is already done with ${h.key}`);
    } else {
      errorToast(
        skipped ? `Could not skip ${h.key}` : `Could not keep ${h.key}`,
      );
    }
  }
  await load();
  saving.value = null;
}

function about(h: AiScanHypothesis): string {
  return [
    `${h.slice.key} ${h.slice.title}`,
    h.severity && `Severity ${h.severity} (estimated)`,
    h.confidence && `Confidence ${h.confidence}`,
  ]
    .filter(Boolean)
    .join(", ");
}

// A skip that has not taken effect yet.
function pending(h: AiScanHypothesis): string {
  const by = h.skipped_by ? `, skipped by ${h.skipped_by.name}` : "";
  return h.status === "iterating"
    ? `Stops after this pass${by}`
    : `Will not be investigated${by}`;
}
</script>

<template>
  <section
    v-if="failed || groups.length > 0 || queue.done.length > 0"
    aria-labelledby="ai-scan-queue-heading"
    class="flex flex-col gap-4 rounded-card border p-4"
  >
    <div class="flex flex-col gap-1">
      <h3
        id="ai-scan-queue-heading"
        class="text-base font-semibold text-foreground-strong"
      >
        Investigation queue
      </h3>
      <p v-if="failed" class="text-sm text-destructive">
        Could not load the queue. It is read again shortly.
      </p>
      <p v-else class="text-sm text-muted-foreground">
        The scan works through these one after another without stopping to ask.
      </p>
    </div>

    <div v-for="g in groups" :key="g.key" class="flex flex-col gap-1">
      <h4
        :id="`ai-scan-queue-${g.key}`"
        class="text-sm font-medium text-foreground-strong"
      >
        {{ g.title }}
      </h4>
      <ol :aria-labelledby="`ai-scan-queue-${g.key}`" class="divide-y">
        <li
          v-for="h in g.items"
          :key="h.key"
          class="flex items-start justify-between gap-3 py-2 text-sm"
        >
          <div class="min-w-0">
            <p class="wrap-anywhere">
              <span class="font-medium">{{ h.key }}</span>
              {{ h.summary ?? h.focus }}
            </p>
            <p class="text-muted-foreground">{{ about(h) }}</p>
            <p v-if="h.skipped_on" class="font-medium">{{ pending(h) }}</p>
          </div>
          <Button
            v-if="props.canSkip"
            variant="outline"
            size="sm"
            :disabled="saving !== null"
            :aria-label="
              h.skipped_on ? `Undo skipping ${h.key}` : `Skip ${h.key}`
            "
            @click="skip(h, !h.skipped_on)"
          >
            {{ h.skipped_on ? "Undo" : "Skip" }}
          </Button>
        </li>
      </ol>
    </div>

    <Collapsible v-if="queue.done.length > 0" v-slot="{ open }">
      <CollapsibleTrigger as-child>
        <Button variant="ghost" size="sm" class="-ml-2">
          <ChevronRight
            class="size-4 transition-transform"
            :class="{ 'rotate-90': open }"
            aria-hidden="true"
          />
          Done ({{ queue.done.length }})
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul aria-label="Done" class="divide-y">
          <li v-for="h in queue.done" :key="h.key" class="py-2 text-sm">
            <p class="wrap-anywhere">
              <span class="font-medium">{{ h.key }}</span>
              {{ h.summary ?? h.focus }}
            </p>
            <p class="text-muted-foreground">{{ endedText(h) }}</p>
          </li>
        </ul>
      </CollapsibleContent>
    </Collapsible>
  </section>
</template>
