<script setup lang="ts">
import { ChevronDown, ChevronUp } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import { Button } from "@/shadcn/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shadcn/ui/sheet";
import { fromInteractive } from "@/utils/interactive-target";

import type { UpdateSelection } from "../composables/useUpdateSelection";
import { rowName } from "../updates.entity";

import MemberVersions from "./MemberVersions.vue";
import UpdateDetails from "./UpdateDetails.vue";

// The side sheet with the selection's open update; closing it hands focus back to its row.
// Previous and next are its neighbours in the list, which J and K also move to.
const props = defineProps<{ selection: UpdateSelection }>();

const row = computed(() => props.selection.sheetRow.value);
const previous = computed(() => props.selection.previous.value);
const next = computed(() => props.selection.next.value);

// Keeps the last row on screen while the sheet slides out.
const shown = ref(row.value);
watch(row, (value) => {
  if (value) shown.value = value;
});

function onOpenChange(open: boolean): void {
  if (!open) props.selection.close();
}

// J moves to the next update and K to the previous, unless typing or with a modifier.
function onKeydown(event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (fromInteractive(event, "typing")) return;
  const to = { j: next.value, k: previous.value }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  if (to) props.selection.show(to);
}
</script>

<template>
  <Sheet :open="row !== null" @update:open="onOpenChange">
    <SheetContent
      class="w-full gap-0 overflow-y-auto sm:max-w-xl"
      @close-auto-focus="selection.restoreFocus"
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
              @click="previous && selection.show(previous)"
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
              @click="next && selection.show(next)"
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          </div>
          <SheetTitle class="break-all">{{ rowName(shown) }}</SheetTitle>
          <SheetDescription>
            <template v-for="(m, i) in shown.members" :key="m.package"
              >{{ i > 0 ? "; " : "" }}<MemberVersions :member="m"
            /></template>
          </SheetDescription>
        </SheetHeader>
        <UpdateDetails :row="shown" class="px-4 pb-6" />
      </template>
    </SheetContent>
  </Sheet>
</template>
