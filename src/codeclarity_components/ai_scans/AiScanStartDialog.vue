<script setup lang="ts">
import { computed, ref, watch } from "vue";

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
  type AiScanEndpoint,
  AiScanEndpointStatus,
} from "./ai-scan-endpoint.entity";

// Chooses the endpoint a new companion scan runs on; failing endpoints show their error and are disabled.
const props = defineProps<{
  endpoints: AiScanEndpoint[];
  starting: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<(e: "start", endpointId: string) => void>();

const isFailing = (e: AiScanEndpoint): boolean =>
  e.status === AiScanEndpointStatus.FAILING;
const chosen = ref("");
const firstUsable = computed(
  () => props.endpoints.find((e) => !isFailing(e))?.id ?? "",
);
watch(open, (isOpen) => isOpen && (chosen.value = firstUsable.value), {
  immediate: true,
});

function label(e: AiScanEndpoint): string {
  const base = `${e.name} (${e.model}), ${e.measured ? "measured" : "unmeasured"}`;
  return isFailing(e)
    ? `${base}: failing, ${e.status_error ?? "check failed"}`
    : base;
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
              :disabled="isFailing(e)"
            >
              {{ label(e) }}
            </NativeSelectOption>
          </NativeSelect>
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
