<script lang="ts" setup>
import { ExternalLink } from "@lucide/vue";
import { refDebounced } from "@vueuse/core";
import { computed, onMounted, ref, watch } from "vue";

import DataTablePagination from "@/base_components/data-table/DataTablePagination.vue";
import { BrandEmphasis, PageHeading } from "@/base_components/page";
import type {
  MemberRole,
  Organization,
} from "@/codeclarity_components/organizations/organization.entity";
import HeaderItem from "@/codeclarity_components/organizations/subcomponents/HeaderItem.vue";
import {
  ProjectRepository,
  ProjectsSortInterface,
} from "@/codeclarity_components/projects/project.repository";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shadcn/ui/alert-dialog";
import { Button } from "@/shadcn/ui/button";
import { Checkbox } from "@/shadcn/ui/checkbox";
import { Input } from "@/shadcn/ui/input";
import { Label } from "@/shadcn/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Spinner } from "@/shadcn/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shadcn/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/shadcn/ui/tabs";
import { useAuthStore } from "@/stores/auth";
import { SortDirection } from "@/utils/api/PaginatedRequestOptions";
import { formatShortDate } from "@/utils/dateUtils";
import { errorToast, successToast } from "@/utils/toasts";

import EditExceptionDialog from "./components/EditExceptionDialog.vue";
import {
  ExceptionEndReason,
  type ExceptionFilters,
  type ExceptionKind,
  ExceptionState,
  type ExceptionView,
  JUSTIFICATION_TEXT,
  KIND_TEXT,
} from "./exception.entity";
import { canManageException } from "./exception-rules";
import { ExceptionsRepository } from "./exceptions.repository";

// The organization's exceptions, to review, edit and revoke in one place.
const props = defineProps<{ orgId: string; page?: string }>();

const PAGE_SIZE = 20;
const EXPIRING_DAYS = 30;

const authStore = useAuthStore();
const repository = new ExceptionsRepository();

const role = ref<MemberRole>();
const projects = ref<{ id: string; name: string }[]>([]);

const state = ref<ExceptionState>(ExceptionState.Active);
const kind = ref<ExceptionKind | "">("");
const project = ref("");
const expiringSoon = ref(false);
const vulnerability = ref("");
const pkg = ref("");
const debouncedVulnerability = refDebounced(vulnerability, 300);
const debouncedPackage = refDebounced(pkg, 300);

const rows = ref<ExceptionView[]>();
const total = ref(0);
const pageIndex = ref(0);
const failed = ref(false);

const filters = computed<ExceptionFilters>(() => ({
  state: state.value,
  ...(kind.value ? { kind: kind.value } : {}),
  ...(project.value ? { project: project.value } : {}),
  ...(expiringSoon.value ? { expiring_within_days: EXPIRING_DAYS } : {}),
  ...(debouncedVulnerability.value.trim()
    ? { vulnerability_id: debouncedVulnerability.value.trim() }
    : {}),
  ...(debouncedPackage.value.trim()
    ? { package: debouncedPackage.value.trim() }
    : {}),
}));
const narrowed = computed(() => Object.keys(filters.value).length > 1);

const STATE_TABS: { value: ExceptionState; label: string }[] = [
  { value: ExceptionState.Active, label: "Active" },
  { value: ExceptionState.Ended, label: "Ended" },
  { value: ExceptionState.All, label: "All" },
];

const emptyText = computed(() => {
  if (narrowed.value) return "No exceptions match.";
  if (state.value === ExceptionState.Active) return "No active exceptions.";
  if (state.value === ExceptionState.Ended) return "No ended exceptions.";
  return "No exceptions yet.";
});

async function load(): Promise<void> {
  if (!authStore.getAuthenticated) return;
  try {
    const list = await repository.listExceptions({
      orgId: props.orgId,
      page: pageIndex.value,
      entriesPerPage: PAGE_SIZE,
      filters: filters.value,
      handleBusinessErrors: true,
    });
    rows.value = list.data;
    total.value = list.total_entries;
    failed.value = false;
  } catch {
    failed.value = true;
  }
}

async function loadProjects(): Promise<void> {
  if (!authStore.getAuthenticated) return;
  try {
    const response = await new ProjectRepository().getProjects({
      orgId: props.orgId,
      pagination: { page: 0, entries_per_page: 100 },
      search: { searchKey: "" },
      sort: {
        sortKey: ProjectsSortInterface.NAME,
        sortDirection: SortDirection.ASC,
      },
      handleBusinessErrors: true,
    });
    projects.value = response.data.map((p) => ({ id: p.id, name: p.name }));
  } catch {
    projects.value = [];
  }
}

watch(filters, () => {
  if (pageIndex.value === 0) void load();
  else pageIndex.value = 0;
});
watch(pageIndex, () => void load());
onMounted(() => {
  void load();
  void loadProjects();
});

function setOrgInfo(info: Organization): void {
  role.value = info.role;
}

const plural = (count: number, noun: string): string =>
  `${count} ${count === 1 ? noun : `${noun}s`}`;

// What the exception covers: a package, one of its versions, or every package.
function target(row: ExceptionView): string {
  if (!row.package) return "Every package";
  return row.version ? `${row.package} ${row.version}` : row.package;
}

function endText(row: ExceptionView): string {
  const on = formatShortDate(row.ended_on);
  if (row.end_reason === ExceptionEndReason.Expired) return `Expired on ${on}`;
  return `Revoked by ${row.ended_by_name ?? "a deleted account"} on ${on}`;
}

const canManage = (row: ExceptionView): boolean =>
  row.ended_on === null && canManageException(role.value, row);

const editing = ref<ExceptionView>();
const editOpen = ref(false);
function askEdit(row: ExceptionView): void {
  editing.value = row;
  editOpen.value = true;
}

const toRevoke = ref<ExceptionView>();
const revokeOpen = ref(false);
const revoking = ref(false);
function askRevoke(row: ExceptionView): void {
  toRevoke.value = row;
  revokeOpen.value = true;
}

async function revoke(): Promise<void> {
  const row = toRevoke.value;
  if (!authStore.getAuthenticated || !row || revoking.value) return;
  revoking.value = true;
  try {
    await repository.revokeException({
      orgId: props.orgId,
      exceptionId: row.id,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    revokeOpen.value = false;
    successToast(`Exception for ${row.vulnerability_id} revoked`);
    await load();
  } catch {
    errorToast("The exception could not be revoked");
  } finally {
    revoking.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <HeaderItem :org-id="props.orgId" @on-org-info="setOrgInfo" />

    <PageHeading
      description="Every recorded decision that a vulnerability needs no remediation, with who made it and what it covers."
    >
      <BrandEmphasis>Exceptions</BrandEmphasis>
    </PageHeading>

    <section class="flex flex-col gap-4" aria-label="Exception list">
      <Tabs v-model="state">
        <TabsList class="w-fit">
          <TabsTrigger
            v-for="tab in STATE_TABS"
            :key="tab.value"
            :value="tab.value"
          >
            {{ tab.label }}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div class="flex flex-wrap items-end gap-3">
        <NativeSelect v-model="kind" aria-label="Kind" class="h-8 text-sm">
          <NativeSelectOption value="">All kinds</NativeSelectOption>
          <NativeSelectOption
            v-for="(text, value) in KIND_TEXT"
            :key="value"
            :value="value"
          >
            {{ text }}
          </NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          v-model="project"
          aria-label="Project"
          class="h-8 text-sm"
        >
          <NativeSelectOption value="">All projects</NativeSelectOption>
          <NativeSelectOption v-for="p in projects" :key="p.id" :value="p.id">
            {{ p.name }}
          </NativeSelectOption>
        </NativeSelect>
        <Input
          v-model="vulnerability"
          aria-label="Vulnerability"
          placeholder="Vulnerability id"
          class="h-8 w-44 text-sm"
        />
        <Input
          v-model="pkg"
          aria-label="Package"
          placeholder="Package"
          class="h-8 w-36 text-sm"
        />
        <div class="flex h-8 items-center gap-2">
          <Checkbox id="exceptions-expiring" v-model="expiringSoon" />
          <Label for="exceptions-expiring" class="text-sm font-normal">
            Expiring within {{ EXPIRING_DAYS }} days
          </Label>
        </div>
      </div>

      <Alert v-if="failed" variant="destructive">
        <AlertDescription>The exceptions could not be loaded.</AlertDescription>
      </Alert>
      <p
        v-else-if="rows && rows.length === 0"
        class="text-sm text-muted-foreground"
      >
        {{ emptyText }}
      </p>
      <div v-else-if="rows" class="overflow-x-auto rounded-lg border">
        <Table>
          <TableCaption class="sr-only">Exceptions</TableCaption>
          <TableHeader>
            <TableRow class="hover:bg-transparent">
              <TableHead>Vulnerability</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead>Decision</TableHead>
              <TableHead>Expiry</TableHead>
              <TableHead>Recorded</TableHead>
              <TableHead>Matches</TableHead>
              <TableHead><span class="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="row in rows" :key="row.id" class="align-top">
              <TableCell>
                <div class="font-medium">{{ row.vulnerability_id }}</div>
                <div class="text-xs text-muted-foreground">
                  {{ target(row) }}
                </div>
              </TableCell>
              <TableCell>{{ row.project_name ?? "Every project" }}</TableCell>
              <TableCell class="max-w-md whitespace-normal">
                <div class="font-medium">{{ KIND_TEXT[row.kind] }}</div>
                <div
                  v-if="row.justification"
                  class="text-xs text-muted-foreground"
                >
                  {{ JUSTIFICATION_TEXT[row.justification] }}
                </div>
                <p class="mt-1 break-words">{{ row.statement }}</p>
                <a
                  v-if="row.external_url"
                  :href="row.external_url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-1 inline-flex items-center gap-1 text-xs underline"
                >
                  Issue
                  <ExternalLink aria-hidden="true" class="size-3" />
                </a>
              </TableCell>
              <TableCell class="whitespace-normal">
                <span v-if="row.ended_on">{{ endText(row) }}</span>
                <span v-else-if="row.expires_on">
                  Expires {{ formatShortDate(row.expires_on) }}
                </span>
                <span v-else class="text-muted-foreground">Never expires</span>
              </TableCell>
              <TableCell class="whitespace-normal">
                <div>{{ row.created_by_name ?? "Deleted account" }}</div>
                <div class="text-xs text-muted-foreground">
                  {{ formatShortDate(row.created_on) }}
                </div>
                <div
                  v-if="row.updated_on !== row.created_on"
                  class="text-xs text-muted-foreground"
                >
                  Updated {{ formatShortDate(row.updated_on) }}
                </div>
              </TableCell>
              <TableCell>
                {{ plural(row.matched_instance_count, "instance") }}
              </TableCell>
              <TableCell class="text-right">
                <div v-if="canManage(row)" class="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    :aria-label="`Edit the exception for ${row.vulnerability_id}`"
                    @click="askEdit(row)"
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    :aria-label="`Revoke the exception for ${row.vulnerability_id}`"
                    @click="askRevoke(row)"
                  >
                    Revoke
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      <DataTablePagination
        v-if="rows && total > PAGE_SIZE"
        :page-index="pageIndex"
        :page-size="PAGE_SIZE"
        :total="total"
        @update:page-index="pageIndex = $event"
      />
    </section>

    <EditExceptionDialog
      v-if="editing"
      v-model:open="editOpen"
      :org-id="props.orgId"
      :exception="editing"
      @edited="() => void load()"
    />

    <AlertDialog v-model:open="revokeOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Revoke the exception for {{ toRevoke?.vulnerability_id }}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Its matching instances come back to the vulnerability lists, Fix
            next and the dashboard at once. The exception stays on record under
            Ended.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="revoking"
            @click="() => void revoke()"
          >
            <Spinner v-if="revoking" />
            Revoke exception
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
