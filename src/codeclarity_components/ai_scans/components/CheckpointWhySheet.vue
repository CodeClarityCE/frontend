<script setup lang="ts">
import { computed } from "vue";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shadcn/ui/sheet";

import type { AiScanCheckpoint } from "../ai-scan.entity";
import { whyEvidence } from "../checkpoint-answer";

import FindingEvidence from "./FindingEvidence.vue";

type Item = AiScanCheckpoint["view"]["items"][number];

// The `why <id>` side sheet: the finding page's explanation, source to sink and citations for one item.
const props = defineProps<{ item: Item | null; linkBase: string | null }>();
const emit = defineEmits<{ close: [] }>();

const evidence = computed(() => whyEvidence(props.item?.why));
</script>

<template>
  <Sheet
    :open="props.item !== null"
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <SheetContent class="w-full gap-0 overflow-y-auto sm:max-w-xl">
      <template v-if="props.item">
        <SheetHeader class="pr-10">
          <SheetTitle>{{ props.item.id }}</SheetTitle>
          <SheetDescription>{{ props.item.summary }}</SheetDescription>
        </SheetHeader>
        <div class="flex flex-col gap-6 px-4 pb-6">
          <p v-if="evidence.description" class="text-sm leading-relaxed">
            {{ evidence.description }}
          </p>
          <section
            v-if="evidence.entryPoints.length > 0"
            aria-labelledby="why-entry-points-heading"
            class="flex flex-col gap-2"
          >
            <h2 id="why-entry-points-heading" class="text-lg font-semibold">
              Entry points
            </h2>
            <ul class="flex flex-col gap-1 font-mono text-sm">
              <li
                v-for="ep in evidence.entryPoints"
                :key="ep"
                class="break-all"
              >
                {{ ep }}
              </li>
            </ul>
          </section>
          <FindingEvidence
            :explanation="evidence.explanation"
            :source-to-sink="evidence.sourceToSink"
            :citations="evidence.citations"
            :link-base="props.linkBase"
            id-prefix="why"
          />
        </div>
      </template>
    </SheetContent>
  </Sheet>
</template>
