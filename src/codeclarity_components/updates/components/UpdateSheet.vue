<script setup lang="ts">
import { ChevronDown, ChevronUp } from "@lucide/vue";
import { ref, watch } from "vue";

import { Button } from "@/shadcn/ui/button";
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
// `previous` and `next` are its neighbours in the list, which J and K also move to.
const props = defineProps<{
  row: AvailableUpdate | null;
  previous: AvailableUpdate | null;
  next: AvailableUpdate | null;
}>();
const emit = defineEmits<{
  close: [];
  closeAutoFocus: [event: Event];
  move: [row: AvailableUpdate];
}>();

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

// J moves to the next update and K to the previous, unless typing or with a modifier.
function onKeydown(event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = event.target as HTMLElement;
  if (target.closest("input, textarea, select, [contenteditable='true']")) {
    return;
  }
  const to = { j: props.next, k: props.previous }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  if (to) emit("move", to);
}
</script>

<template>
  <Sheet :open="row !== null" @update:open="onOpenChange">
    <SheetContent
      class="w-full gap-0 overflow-y-auto sm:max-w-xl"
      @close-auto-focus="emit('closeAutoFocus', $event)"
      @keydown="onKeydown"
    >
      <template v-if="shown">
        <SheetHeader class="pr-10">
          <!-- aria-disabled keeps focus on a button at the list's end, so J and K still work. -->
          <div class="flex gap-1 [&>[aria-disabled=true]]:opacity-50">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous update"
              aria-keyshortcuts="K"
              title="Previous update (K)"
              :aria-disabled="!previous"
              @click="previous && emit('move', previous)"
            >
              <ChevronUp aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next update"
              aria-keyshortcuts="J"
              title="Next update (J)"
              :aria-disabled="!next"
              @click="next && emit('move', next)"
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          </div>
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
