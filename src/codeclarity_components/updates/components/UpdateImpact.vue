<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";
import { computed } from "vue";

import { orgVulnerabilityRoute } from "@/codeclarity_components/vulnerabilities/organization-vulnerability-route";
import { Badge, type BadgeVariants } from "@/shadcn/ui/badge";
import { useUserStore } from "@/stores/user";

import {
  type AvailableUpdate,
  ImpactLevel,
  ImpactLevelLabels,
  ImpactReasonLabels,
} from "../updates.entity";

// A row's impact level with its reasons, the vulnerabilities it fixes and its changelog link.
const props = defineProps<{ row: AvailableUpdate }>();

const userStore = useUserStore();
// A group row links each member's changelog; new dependencies are listed once.
const changelogs = computed(() =>
  props.row.members.filter((m) => m.changelog_url),
);
const newDependencies = computed(() => [
  ...new Set(props.row.members.flatMap((m) => m.new_dependencies)),
]);

const LEVEL_VARIANTS: Record<ImpactLevel, BadgeVariants["variant"]> = {
  [ImpactLevel.High]: "destructive",
  [ImpactLevel.Review]: "default",
  [ImpactLevel.Low]: "secondary",
};

// Fix next links each entry to the organization page of its worst vulnerability.
const fixesRoute = computed(() => {
  const orgId = userStore.getDefaultOrg?.id;
  const id = props.row.resolved_vulnerability_id;
  return orgId && id ? orgVulnerabilityRoute(orgId, id) : null;
});

const fixesLabel = computed(() =>
  props.row.resolved_vulnerability_count === 1
    ? "Fixes 1 vulnerability"
    : `Fixes ${props.row.resolved_vulnerability_count} vulnerabilities`,
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5">
    <Badge :variant="LEVEL_VARIANTS[row.impact]">{{
      ImpactLevelLabels[row.impact]
    }}</Badge>
    <ul aria-label="Impact reasons" class="flex flex-wrap gap-1.5">
      <li v-for="reason in row.impact_reasons" :key="reason">
        <Badge variant="outline">{{ ImpactReasonLabels[reason] }}</Badge>
      </li>
    </ul>
    <RouterLink
      v-if="fixesRoute && row.resolved_vulnerability_count > 0"
      :to="fixesRoute"
      class="text-xs font-medium text-foreground underline underline-offset-4 hover:no-underline"
      >{{ fixesLabel }}</RouterLink
    >
    <a
      v-for="member in changelogs"
      :key="member.package"
      :href="member.changelog_url!"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      <span :class="{ 'sr-only': row.members.length === 1 }">{{
        member.package
      }}</span>
      Changelog
      <ExternalLink aria-hidden="true" class="size-3" />
    </a>
  </div>
  <p
    v-if="newDependencies.length > 0"
    class="text-xs break-all text-muted-foreground"
  >
    New dependencies: {{ newDependencies.join(", ") }}
  </p>
</template>
