<script setup lang="ts">
import { computed } from "vue";

import { Badge } from "@/shadcn/ui/badge";

import { type AvailableUpdate, ImpactReasonLabels } from "../updates.entity";

import UpdateImpactBadge from "./UpdateImpactBadge.vue";

// A row's impact level with its reasons and the dependencies it adds.
const props = defineProps<{ row: AvailableUpdate }>();

// A group row lists new dependencies once.
const newDependencies = computed(() => [
  ...new Set(props.row.members.flatMap((m) => m.new_dependencies)),
]);
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5">
    <UpdateImpactBadge :level="row.impact" />
    <ul aria-label="Impact reasons" class="flex flex-wrap gap-1.5">
      <li v-for="reason in row.impact_reasons" :key="reason">
        <Badge variant="outline">{{ ImpactReasonLabels[reason] }}</Badge>
      </li>
    </ul>
  </div>
  <p
    v-if="newDependencies.length > 0"
    class="text-xs break-all text-muted-foreground"
  >
    New dependencies: {{ newDependencies.join(", ") }}
  </p>
</template>
