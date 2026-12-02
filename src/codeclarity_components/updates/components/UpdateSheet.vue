<script setup lang="ts">
import { ref, watch } from "vue";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shadcn/ui/sheet";

import { type AvailableUpdate, rowName } from "../updates.entity";

import UpdateDetails from "./UpdateDetails.vue";

// The side sheet with one update's details; closing it hands focus back to the caller.
const props = defineProps<{ row: AvailableUpdate | null }>();
const emit = defineEmits<{ close: []; closeAutoFocus: [event: Event] }>();

// Keeps the last row on screen while the sheet slides out.
const shown = ref(props.row);
watch(
  () => props.row,
  (row) => {
    if (row) shown.value = row;
  },
);

function onOpenChange(open: boolean): void {
  if (!open) emit("close");
}
</script>

<template>
  <Sheet :open="row !== null" @update:open="onOpenChange">
    <SheetContent
      class="w-full gap-0 overflow-y-auto sm:max-w-xl"
      @close-auto-focus="emit('closeAutoFocus', $event)"
    >
      <template v-if="shown">
        <SheetHeader class="pr-10">
          <SheetTitle class="break-all">{{ rowName(shown) }}</SheetTitle>
          <SheetDescription>
            {{
              shown.members
                .map(
                  (m) =>
                    `${m.package} ${m.resolved_versions.join(", ")} to ${m.target_version}`,
                )
                .join("; ")
            }}
          </SheetDescription>
        </SheetHeader>
        <UpdateDetails :row="shown" class="px-4 pb-6" />
      </template>
    </SheetContent>
  </Sheet>
</template>
