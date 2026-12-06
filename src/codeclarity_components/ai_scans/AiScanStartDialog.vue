<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import { Button } from "@/shadcn/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";

import {
  type ActiveAiScan,
  AI_SCAN_STATUS_LABELS,
  type AiScanEarlierRun,
} from "./ai-scan.entity";
import { blockedReason, destinationNotice } from "./ai-scan-consent";
import type { AiScanEndpoint } from "./ai-scan-endpoint.entity";
import { repeatWarning } from "./ai-scan-queue";

// Chooses the endpoint a new companion scan runs on; failing endpoints, and hosted ones without
// consent or on a project that keeps them off, are disabled with the reason. A notice says where code goes.
// Warns when the commit was scanned before, and shows a refused start with links to the active scans.
const props = defineProps<{
  endpoints: AiScanEndpoint[];
  hostedAllowed: boolean;
  starting: boolean;
  earlierRun: AiScanEarlierRun | null;
  refusal: { message: string; scans: ActiveAiScan[] } | null;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<(e: "start", endpointId: string) => void>();

const blocked = (e: AiScanEndpoint): string | null =>
  blockedReason(e, props.hostedAllowed);
const chosen = ref("");
const firstUsable = computed(
  () => props.endpoints.find((e) => blocked(e) === null)?.id ?? "",
);
const chosenEndpoint = computed(() =>
  props.endpoints.find((e) => e.id === chosen.value),
);
watch(open, (isOpen) => isOpen && (chosen.value = firstUsable.value), {
  immediate: true,
});

function label(e: AiScanEndpoint): string {
  const base = `${e.name} (${e.model}), ${e.measured ? "measured" : "unmeasured"}`;
  const reason = blocked(e);
  return reason === null ? base : `${base}: ${reason}`;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent>
      <form
        class="flex flex-col gap-4"
        @submit.prevent="chosen && emit('start', chosen)"
      >
        <DialogHeader>
          <DialogTitle>Start an AI scan</DialogTitle>
          <DialogDescription>
            A companion scan stops at each checkpoint for your decisions.
            Measured endpoints run the configuration the preview was tested
            with.
          </DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-1.5">
          <label for="ai-scan-endpoint" class="text-sm font-medium">
            Model endpoint
          </label>
          <NativeSelect
            id="ai-scan-endpoint"
            v-model="chosen"
            wrapper-class="w-full"
          >
            <NativeSelectOption
              v-for="e in props.endpoints"
              :key="e.id"
              :value="e.id"
              :disabled="blocked(e) !== null"
            >
              {{ label(e) }}
            </NativeSelectOption>
          </NativeSelect>
        </div>
        <p
          v-if="chosenEndpoint"
          role="note"
          class="text-sm text-muted-foreground"
        >
          {{ destinationNotice(chosenEndpoint) }}
        </p>
        <p
          v-if="props.earlierRun"
          class="rounded-md border border-warning bg-warning-subtle px-3 py-2 text-sm"
        >
          {{ repeatWarning(props.earlierRun) }}
        </p>
        <div
          v-if="props.refusal"
          role="alert"
          class="flex flex-col gap-1.5 rounded-md border border-destructive/40 px-3 py-2 text-sm"
        >
          <p>{{ props.refusal.message }}</p>
          <ul class="flex flex-col gap-1">
            <li v-for="scan in props.refusal.scans" :key="scan.id">
              <RouterLink
                :to="{
                  name: 'aiScan',
                  params: { projectId: scan.project_id, scanId: scan.id },
                }"
                class="underline underline-offset-4 hover:no-underline"
              >
                {{ scan.project_name }},
                {{ AI_SCAN_STATUS_LABELS[scan.status] }}
              </RouterLink>
            </li>
          </ul>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" @click="open = false">
            Cancel
          </Button>
          <Button type="submit" :disabled="!chosen || props.starting">
            Start
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
