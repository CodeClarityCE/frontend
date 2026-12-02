<script setup lang="ts">
import { computed } from "vue";

import { orgVulnerabilityRoute } from "@/codeclarity_components/vulnerabilities/organization-vulnerability-route";
import { useUserStore } from "@/stores/user";

import type { AvailableUpdate } from "../updates.entity";

// Links the organization page of the worst vulnerability a row fixes.
const props = defineProps<{ row: AvailableUpdate }>();

const userStore = useUserStore();
const fixesRoute = computed(() => {
  const orgId = userStore.getDefaultOrg?.id;
  const id = props.row.resolved_vulnerability_id;
  return orgId && id && props.row.resolved_vulnerability_count > 0
    ? orgVulnerabilityRoute(orgId, id)
    : null;
});

const fixesLabel = computed(() =>
  props.row.resolved_vulnerability_count === 1
    ? "Fixes 1 vulnerability"
    : `Fixes ${props.row.resolved_vulnerability_count} vulnerabilities`,
);
</script>

<template>
  <RouterLink
    v-if="fixesRoute"
    :to="fixesRoute"
    class="text-xs font-medium text-foreground underline underline-offset-4 hover:no-underline"
    >{{ fixesLabel }}</RouterLink
  >
</template>
