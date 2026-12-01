<script setup lang="ts">
import { Pause } from "@lucide/vue";
import { ref } from "vue";

import { Button } from "@/shadcn/ui/button";

import type { AvailableUpdate } from "../updates.entity";

import HoldUpdateDialog from "./HoldUpdateDialog.vue";

// The Hold button of a row, with its dialog.
defineProps<{ orgId: string; row: AvailableUpdate }>();
const emit = defineEmits<{ placed: [] }>();

const open = ref(false);
</script>

<template>
  <Button
    variant="outline"
    size="sm"
    :aria-label="`Hold ${row.members[0]!.package} ${row.members[0]!.target_version}`"
    @click="open = true"
  >
    <Pause aria-hidden="true" />
    Hold
  </Button>
  <HoldUpdateDialog
    v-model:open="open"
    :org-id="orgId"
    :row="row"
    @placed="emit('placed')"
  />
</template>
