<script setup lang="ts">
import { RouterLink } from "vue-router";

import InfoMarkdown from "@/base_components/ui/InfoMarkdown.vue";

import type { TicketDetails } from "../tickets.entity";

// A ticket made from an AI scan finding: the finding as Copy as issue writes it, and a link to its latest scan.
defineProps<{ ticket: TicketDetails }>();
</script>

<template>
  <section
    aria-labelledby="ticket-ai-finding"
    class="flex flex-col gap-4 rounded-card border bg-card p-5"
  >
    <h2
      id="ticket-ai-finding"
      class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
    >
      AI scan finding
    </h2>
    <p v-if="ticket.ai_finding" class="text-sm">
      <RouterLink
        :to="{
          name: 'aiScanFinding',
          params: {
            projectId: ticket.ai_finding.project_id,
            scanId: ticket.ai_finding.ai_scan_id,
            findingKey: ticket.ai_finding.key,
          },
        }"
        class="font-medium text-brand-subtle-foreground underline-offset-4 hover:underline"
        >Open {{ ticket.ai_finding.key }} in its latest AI scan</RouterLink
      >
    </p>
    <p v-else class="text-sm text-muted-foreground">
      The scans with this finding have been deleted.
    </p>
    <InfoMarkdown
      v-if="ticket.description"
      class="flex flex-col gap-2 border-t pt-4 text-sm break-words text-foreground"
      :markdown="ticket.description"
      linkify
    />
  </section>
</template>
