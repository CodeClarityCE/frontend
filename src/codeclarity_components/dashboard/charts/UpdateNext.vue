<script setup lang="ts">
import { ref } from "vue";

import {
  type AvailableUpdate,
  ImpactLevel,
  ImpactLevelLabels,
  UpdatesTab,
} from "@/codeclarity_components/updates/updates.entity";
import { UpdatesRepository } from "@/codeclarity_components/updates/updates.repository";
import { Badge, type BadgeVariants } from "@/shadcn/ui/badge";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";

import CardState from "../layout/CardState.vue";

/** How many updates the card shows */
const SHOWN = 5;

// The organization's newest eligible updates, with their impact level.
const authStore = useAuthStore();
const userStore = useUserStore();
const repository = new UpdatesRepository();

const rows = ref<AvailableUpdate[]>([]);
const loading = ref(true);
const error = ref(false);

async function fetch(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !authStore.getAuthenticated) return;
  loading.value = true;
  error.value = false;
  try {
    const list = await repository.getUpdates({
      orgId,
      tab: UpdatesTab.Eligible,
      limit: SHOWN,
      handleBusinessErrors: true,
    });
    rows.value = list.rows;
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
void fetch();

const LEVEL_VARIANTS: Record<ImpactLevel, BadgeVariants["variant"]> = {
  [ImpactLevel.High]: "destructive",
  [ImpactLevel.Review]: "default",
  [ImpactLevel.Low]: "secondary",
};

const projectCount = (row: AvailableUpdate): string =>
  row.project_count === 1 ? "1 project" : `${row.project_count} projects`;
</script>

<template>
  <CardState
    label="Update next list"
    :loading="loading"
    :error="error"
    :empty="rows.length === 0"
    empty-text="Nothing to update: every declared dependency is on its newest eligible version."
    @retry="() => void fetch()"
  >
    <div class="flex flex-col gap-3">
      <ol aria-label="Updates to take next" class="flex flex-col divide-y">
        <li
          v-for="row in rows"
          :key="row.key"
          data-testid="update-next-entry"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div class="flex min-w-0 flex-col gap-1.5">
            <h3 class="font-medium break-all">
              {{
                row.update_group_name ??
                row.members.map((m) => m.package).join(", ")
              }}
            </h3>
            <p
              v-for="member in row.members"
              :key="`${member.package}@${member.target_version}`"
              class="text-sm break-all text-muted-foreground"
            >
              {{ row.update_group_name ? `${member.package} ` : ""
              }}{{ member.resolved_versions.join(", ") }} to
              <span class="font-medium text-foreground">{{
                member.target_version
              }}</span>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <Badge v-if="row.is_new">New</Badge>
            <Badge :variant="LEVEL_VARIANTS[row.impact]">{{
              ImpactLevelLabels[row.impact]
            }}</Badge>
            <span class="text-xs text-muted-foreground">{{
              projectCount(row)
            }}</span>
          </div>
        </li>
      </ol>
      <RouterLink
        :to="{ name: 'updates' }"
        class="w-fit text-sm font-medium text-foreground underline underline-offset-4 hover:no-underline"
        >All updates</RouterLink
      >
    </div>
  </CardState>
</template>
