<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import { Button } from "@/shadcn/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shadcn/ui/collapsible";

import {
  type AiScan,
  type AiScanHypothesis,
  AiScanHypothesisStatus,
} from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";

// The hypotheses triage gave so far, read when opened and again when there are more.
const props = defineProps<{
  orgId: string;
  projectId: string;
  scan: AiScan;
}>();

const repository = new AiScansRepository();
const open = ref(false);
const hypotheses = ref<AiScanHypothesis[] | null>(null);
const failed = ref(false);

const found = computed(() => props.scan.progress?.hypothesesFound ?? 0);
const label = computed(() => {
  const text = `${found.value} ${found.value === 1 ? "hypothesis" : "hypotheses"}`;
  // Triage is over once it picked, so the count no longer grows.
  return props.scan.progress?.hypothesesCap === undefined
    ? text
    : `${text} so far`;
});

async function load(): Promise<void> {
  if (!open.value) return;
  try {
    hypotheses.value = await repository.listHypotheses({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
    failed.value = false;
  } catch {
    // A failed refresh keeps the last list.
    failed.value = hypotheses.value === null;
  }
}
watch([open, found, () => props.scan.stage], load);

// Where the hypothesis stands once triage picked; nothing to say before that.
const STATUS_LABELS: Record<AiScanHypothesisStatus, string | null> = {
  [AiScanHypothesisStatus.PROPOSED]: null,
  [AiScanHypothesisStatus.PICKED]: "Will be investigated",
  [AiScanHypothesisStatus.NOT_PICKED]: "Not picked",
  [AiScanHypothesisStatus.REJECTED]: "Rejected",
  [AiScanHypothesisStatus.ITERATING]: "Being investigated",
  [AiScanHypothesisStatus.STOPPED]: "Investigated",
};

function about(h: AiScanHypothesis): string {
  return [
    `${h.slice.key} ${h.slice.title}`,
    h.severity && `Severity ${h.severity} (estimated)`,
    h.confidence && `Confidence ${h.confidence}`,
    h.stop === "user-skipped" ? "Skipped" : STATUS_LABELS[h.status],
  ]
    .filter(Boolean)
    .join(", ");
}
</script>

<template>
  <Collapsible v-model:open="open">
    <CollapsibleTrigger as-child>
      <Button variant="ghost" size="sm" class="-ml-2">
        <ChevronRight
          class="size-4 transition-transform"
          :class="{ 'rotate-90': open }"
          aria-hidden="true"
        />
        {{ label }}
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <p v-if="failed" class="mt-2 text-sm text-destructive">
        Could not load the hypotheses. Close and open the list to try again.
      </p>
      <p
        v-else-if="hypotheses === null"
        class="mt-2 text-sm text-muted-foreground"
      >
        Loading the hypotheses
      </p>
      <template v-else>
        <p class="mt-2 text-sm text-muted-foreground">
          Suspected flaws, not findings. Only those marked as investigated were
          checked further.
        </p>
        <ul aria-label="Hypotheses" class="mt-2 flex flex-col divide-y">
          <li v-for="h in hypotheses" :key="h.key" class="py-2 text-sm">
            <p>
              <span class="font-medium">{{ h.key }}</span>
              {{ h.summary ?? h.focus }}
            </p>
            <p class="text-muted-foreground">{{ about(h) }}</p>
          </li>
        </ul>
      </template>
    </CollapsibleContent>
  </Collapsible>
</template>
