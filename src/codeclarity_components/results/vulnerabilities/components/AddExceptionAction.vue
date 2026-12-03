<script setup lang="ts">
import { ChevronDown, ShieldCheck } from "@lucide/vue";
import { computed } from "vue";

import { Button } from "@/shadcn/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/shadcn/ui/dropdown-menu";

import type { AffectedDeps, VulnerabilityMerged } from "../VulnStats";

// "Add exception" for a finding's affected entries that have none: a button for one, a menu for several.
const props = defineProps<{ finding: VulnerabilityMerged }>();
const emit = defineEmits<{ add: [affected: AffectedDeps] }>();

const open = computed(() => props.finding.Affected.filter((a) => !a.exception));
const only = computed(() =>
  open.value.length === 1 ? open.value[0] : undefined,
);

const entryName = (affected: AffectedDeps): string =>
  `${affected.AffectedDependency} ${affected.AffectedVersion}`;
</script>

<template>
  <Button
    v-if="only"
    size="sm"
    variant="outline"
    class="gap-1"
    @click="emit('add', only)"
  >
    <ShieldCheck aria-hidden="true" class="size-3.5" />
    Add exception<span class="sr-only"> for {{ entryName(only) }}</span>
  </Button>
  <DropdownMenu v-else-if="open.length > 1">
    <DropdownMenuTrigger as-child>
      <Button size="sm" variant="outline" class="gap-1">
        <ShieldCheck aria-hidden="true" class="size-3.5" />
        Add exception
        <ChevronDown aria-hidden="true" class="size-3.5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-56">
      <DropdownMenuLabel>Which package?</DropdownMenuLabel>
      <DropdownMenuItem
        v-for="affected in open"
        :key="entryName(affected)"
        @select="emit('add', affected)"
      >
        {{ entryName(affected) }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
