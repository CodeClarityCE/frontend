<script setup lang="ts">
import { ref } from "vue";

import AddExceptionDialog, {
  type ExceptionTarget,
} from "@/codeclarity_components/exceptions/components/AddExceptionDialog.vue";
import { ticketRoute } from "@/codeclarity_components/tickets/ticket-route";
import { TicketStatusLabels } from "@/codeclarity_components/tickets/tickets.entity";
import type { FixNextEntry } from "@/codeclarity_components/vulnerabilities/fix_next.entity";
import { OrganizationVulnerabilitiesRepository } from "@/codeclarity_components/vulnerabilities/organization_vulnerabilities.repository";
import { RemediationKind } from "@/codeclarity_components/vulnerabilities/organization_vulnerability.entity";
import { orgVulnerabilityRoute } from "@/codeclarity_components/vulnerabilities/organization-vulnerability-route";
import { Button } from "@/shadcn/ui/button";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";

import CardState from "../layout/CardState.vue";

import FixNextReasons from "./FixNextReasons.vue";

// The organization's remediations, most urgent first, with the reasons for their rank.
const authStore = useAuthStore();
const userStore = useUserStore();
const repository = new OrganizationVulnerabilitiesRepository();

const entries = ref<FixNextEntry[]>([]);
// The organization the entries belong to, for their links.
const shownOrg = ref("");
const loading = ref(true);
const error = ref(false);

async function fetch(): Promise<void> {
  const orgId = userStore.getDefaultOrg?.id;
  if (!orgId || !authStore.getAuthenticated) return;
  loading.value = true;
  error.value = false;
  try {
    shownOrg.value = orgId;
    entries.value = await repository.getFixNext({
      orgId,
      handleBusinessErrors: true,
    });
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
void fetch();

// The entry an exception is being added for, if any.
const exceptionTarget = ref<ExceptionTarget>();
const dialogOpen = ref(false);

// An entry has no installed version or ecosystem; its projects are those of its remediations.
function addException(entry: FixNextEntry): void {
  const projects = new Map<string, string>();
  for (const r of entry.remediations)
    projects.set(r.project_id, r.project_name);
  exceptionTarget.value = {
    vulnerability_id: entry.vulnerability_id,
    package: entry.package,
    installed_version: null,
    projects: [...projects].map(([id, name]) => ({ id, name })),
  };
  dialogOpen.value = true;
}

const plural = (count: number, noun: string, many = `${noun}s`): string =>
  `${count} ${count === 1 ? noun : many}`;

const title = (entry: FixNextEntry): string =>
  `${entry.kind === RemediationKind.ForceVersion ? "Force" : "Upgrade"} ${entry.package} to ${entry.target_version}`;

// The ticket state of an entry: its one ticket, how many of its projects have one, or none.
function ticketState(entry: FixNextEntry): {
  text: string;
  ticketId?: string;
} {
  const tickets = entry.remediations.flatMap((r) =>
    r.ticket ? [r.ticket] : [],
  );
  if (tickets.length === 0) return { text: "No ticket" };
  if (entry.remediations.length === 1) {
    return {
      text: TicketStatusLabels[tickets[0]!.status],
      ticketId: tickets[0]!.id,
    };
  }
  return {
    text: `${tickets.length} of ${entry.remediations.length} ticketed`,
  };
}
</script>

<template>
  <CardState
    label="Fix next list"
    :loading="loading"
    :error="error"
    :empty="entries.length === 0"
    empty-text="Nothing to fix: no remediation resolves a vulnerability in your projects."
    @retry="() => void fetch()"
  >
    <ol aria-label="Remediations to fix next" class="flex flex-col divide-y">
      <li
        v-for="entry in entries"
        :key="`${entry.kind} ${entry.package} ${entry.target_version}`"
        data-testid="fix-next-entry"
        class="flex flex-wrap items-center justify-between gap-3 py-3"
      >
        <div class="flex min-w-0 flex-col gap-1.5">
          <h3 class="truncate font-medium">
            <RouterLink
              :to="orgVulnerabilityRoute(shownOrg, entry.vulnerability_id)"
              class="hover:underline focus-visible:underline focus-visible:outline-none"
              >{{ title(entry) }}</RouterLink
            >
          </h3>
          <div class="flex flex-wrap items-center gap-1.5">
            <FixNextReasons :rank="entry.rank" />
            <span class="text-xs text-muted-foreground">
              {{
                plural(
                  entry.vulnerability_count,
                  "vulnerability",
                  "vulnerabilities",
                )
              }}
              in {{ plural(entry.project_count, "project") }}
            </span>
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-3">
          <Button
            variant="link"
            size="sm"
            class="h-auto p-0"
            @click="addException(entry)"
          >
            Add exception<span class="sr-only">
              for {{ entry.vulnerability_id }} in {{ entry.package }}</span
            >
          </Button>
          <RouterLink
            v-if="ticketState(entry).ticketId"
            data-testid="fix-next-ticket"
            :to="ticketRoute(ticketState(entry).ticketId ?? '')"
            class="text-sm hover:underline"
            >{{ ticketState(entry).text }}</RouterLink
          >
          <span
            v-else
            data-testid="fix-next-ticket"
            class="text-sm text-muted-foreground"
            >{{ ticketState(entry).text }}</span
          >
        </div>
      </li>
    </ol>
    <AddExceptionDialog
      v-if="exceptionTarget"
      v-model:open="dialogOpen"
      :org-id="shownOrg"
      :target="exceptionTarget"
      @created="() => void fetch()"
    />
  </CardState>
</template>
