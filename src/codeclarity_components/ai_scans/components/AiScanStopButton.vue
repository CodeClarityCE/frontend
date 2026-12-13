<script setup lang="ts">
import { ref } from "vue";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shadcn/ui/alert-dialog";
import { Button } from "@/shadcn/ui/button";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { formatShortDate } from "@/utils/dateUtils";
import { errorToast, successToast } from "@/utils/toasts";

import type { AiScan } from "../ai-scan.entity";
import { AiScansRepository } from "../ai-scans.repository";

// Stops a started scan after a confirmation; it ends its step, checks citations and keeps its findings.
const props = withDefaults(
  defineProps<{
    orgId: string;
    projectId: string;
    scan: Pick<AiScan, "id" | "created_on">;
    size?: "sm" | "default";
  }>(),
  { size: "default" },
);
const emit = defineEmits<(e: "stopped") => void>();

const repository = new AiScansRepository();
const open = ref(false);
const stopping = ref(false);

async function stop(): Promise<void> {
  if (stopping.value) return;
  stopping.value = true;
  try {
    await repository.stopScan({
      orgId: props.orgId,
      projectId: props.projectId,
      scanId: props.scan.id,
      handleBusinessErrors: true,
    });
    successToast("The AI scan stops after its current step");
  } catch (err) {
    // A scan that ended meanwhile shows its new state after the refresh.
    if (
      !(err instanceof BusinessLogicError) ||
      err.error_code !== APIErrors.AiScanNotActive
    ) {
      errorToast("Could not stop the AI scan");
    }
  } finally {
    stopping.value = false;
    open.value = false;
  }
  emit("stopped");
}
</script>

<template>
  <Button
    variant="outline"
    :size="props.size"
    :disabled="stopping"
    :aria-label="`Stop the AI scan of ${formatShortDate(props.scan.created_on)}`"
    @click="open = true"
  >
    Stop
  </Button>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Stop this AI scan?</AlertDialogTitle>
        <AlertDialogDescription>
          The scan ends its current step, merges and checks the citations of the
          findings so far, then stops. Its findings are kept. A stopped scan
          cannot be resumed.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button
          variant="destructive"
          :disabled="stopping"
          @click="() => void stop()"
        >
          Stop the scan
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
