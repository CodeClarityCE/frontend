<script setup lang="ts">
import { computed, ref, watch } from "vue";

import {
  ANTHROPIC_BASE_URL,
  consentLine,
} from "@/codeclarity_components/ai_scans/ai-scan-consent";
import {
  AI_SCAN_ENDPOINT_STATUS_LABELS,
  AiScanConsentState,
  type AiScanEndpoint,
  AiScanEndpointKind,
  AiScanEndpointStatus,
} from "@/codeclarity_components/ai_scans/ai-scan-endpoint.entity";
import { AiScanEndpointsRepository } from "@/codeclarity_components/ai_scans/ai-scan-endpoints.repository";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/ui/dialog";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shadcn/ui/table";
import { formatShortDate } from "@/utils/dateUtils";
import { errorToast, successToast } from "@/utils/toasts";

import AiScanConsentForm from "./AiScanConsentForm.vue";
import AiScanEndpointDialog from "./AiScanEndpointDialog.vue";

// The organization's model endpoints on the AI scans card: add, edit, test and delete;
// for hosted ones, withdraw consent or give it again.
const props = defineProps<{ orgId: string }>();

const repository = new AiScanEndpointsRepository();
const endpoints = ref<AiScanEndpoint[] | null>(null);
const editing = ref<AiScanEndpoint | null>(null);
const dialogOpen = ref(false);
const toDelete = ref<AiScanEndpoint | null>(null);
const deleteOpen = ref(false);
const deleting = ref(false);
const testing = ref<string | null>(null);
const toWithdraw = ref<AiScanEndpoint | null>(null);
const withdrawOpen = ref(false);
const toConsent = ref<AiScanEndpoint | null>(null);
const consentOpen = ref(false);
const consent = ref<{ authorized: boolean; text_version: number } | null>(null);
const consenting = ref(false);
const consentTitle = computed(() =>
  toConsent.value?.consent_state === AiScanConsentState.NEEDS_RENEWAL
    ? `Renew consent for ${toConsent.value.name}`
    : `Give consent for ${toConsent.value?.name ?? ""}`,
);

async function load(): Promise<void> {
  try {
    endpoints.value = await repository.list({
      orgId: props.orgId,
      handleBusinessErrors: true,
    });
  } catch {
    endpoints.value = null;
    errorToast("The model endpoints could not be loaded");
  }
}
watch(() => props.orgId, load, { immediate: true });

function openAdd(): void {
  editing.value = null;
  dialogOpen.value = true;
}

function openEdit(endpoint: AiScanEndpoint): void {
  editing.value = endpoint;
  dialogOpen.value = true;
}

function askDelete(endpoint: AiScanEndpoint): void {
  toDelete.value = endpoint;
  deleteOpen.value = true;
}

async function confirmDelete(): Promise<void> {
  const endpoint = toDelete.value;
  if (!endpoint || deleting.value) return;
  deleting.value = true;
  try {
    await repository.remove({
      orgId: props.orgId,
      endpointId: endpoint.id,
      handleBusinessErrors: true,
    });
    successToast(`${endpoint.name} deleted`);
    deleteOpen.value = false;
    await load();
  } catch {
    errorToast("The endpoint could not be deleted");
  } finally {
    deleting.value = false;
  }
}

const isHosted = (e: AiScanEndpoint): boolean =>
  e.kind === AiScanEndpointKind.ANTHROPIC;
const consentGiven = (e: AiScanEndpoint): boolean =>
  e.consent_state === AiScanConsentState.GIVEN;

function askWithdraw(endpoint: AiScanEndpoint): void {
  toWithdraw.value = endpoint;
  withdrawOpen.value = true;
}

async function confirmWithdraw(): Promise<void> {
  const endpoint = toWithdraw.value;
  if (!endpoint || consenting.value) return;
  consenting.value = true;
  try {
    await repository.withdrawConsent({
      orgId: props.orgId,
      endpointId: endpoint.id,
      handleBusinessErrors: true,
    });
    successToast(`Consent for ${endpoint.name} withdrawn`);
    withdrawOpen.value = false;
    await load();
  } catch {
    errorToast("Consent could not be withdrawn");
  } finally {
    consenting.value = false;
  }
}

function askConsent(endpoint: AiScanEndpoint): void {
  toConsent.value = endpoint;
  consent.value = null;
  consentOpen.value = true;
}

async function confirmConsent(): Promise<void> {
  const endpoint = toConsent.value;
  if (!endpoint || !consent.value || consenting.value) return;
  consenting.value = true;
  try {
    await repository.giveConsent({
      orgId: props.orgId,
      endpointId: endpoint.id,
      textVersion: consent.value.text_version,
      handleBusinessErrors: true,
    });
    successToast(`Consent for ${endpoint.name} recorded`);
    consentOpen.value = false;
    await load();
  } catch {
    errorToast("Consent could not be recorded");
  } finally {
    consenting.value = false;
  }
}

async function test(endpoint: AiScanEndpoint): Promise<void> {
  if (testing.value) return;
  testing.value = endpoint.id;
  try {
    await repository.test({
      orgId: props.orgId,
      endpointId: endpoint.id,
      handleBusinessErrors: true,
    });
    await load();
  } catch {
    errorToast("The connection test could not run");
  } finally {
    testing.value = null;
  }
}

// Kind and where it runs; for Anthropic the key's last 4 characters and the cost cap.
function endpointLine(endpoint: AiScanEndpoint): string {
  if (endpoint.kind !== AiScanEndpointKind.ANTHROPIC) {
    return `Ollama. Code is sent to ${endpoint.base_url ?? ""}`;
  }
  const parts = ["Anthropic"];
  if (endpoint.api_key_last4)
    parts.push(`key ending ${endpoint.api_key_last4}`);
  if (typeof endpoint.max_cost_per_scan_usd === "number") {
    parts.push(`up to $${endpoint.max_cost_per_scan_usd.toFixed(2)} a scan`);
  }
  return parts.join(", ");
}

function statusLabel(endpoint: AiScanEndpoint): string {
  return AI_SCAN_ENDPOINT_STATUS_LABELS[
    endpoint.status ?? AiScanEndpointStatus.UNCHECKED
  ];
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="font-medium text-foreground-strong">Model endpoints</h3>
      <Button variant="outline" size="sm" @click="openAdd">
        Add endpoint
      </Button>
    </div>
    <p
      v-if="endpoints && endpoints.length === 0"
      class="text-sm text-muted-foreground"
    >
      No model endpoint yet. Add a local Ollama or the Anthropic API to start AI
      scans.
    </p>
    <Table v-else-if="endpoints">
      <TableCaption class="sr-only">Model endpoints</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Model</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Last checked</TableHead>
          <TableHead><span class="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="endpoint in endpoints" :key="endpoint.id">
          <TableCell>
            <div class="font-medium">{{ endpoint.name }}</div>
            <div class="text-xs text-muted-foreground">
              {{ endpointLine(endpoint) }}
            </div>
            <div
              v-if="consentLine(endpoint)"
              class="text-xs"
              :class="
                consentGiven(endpoint)
                  ? 'text-muted-foreground'
                  : 'font-medium text-destructive'
              "
            >
              {{ consentLine(endpoint) }}
            </div>
          </TableCell>
          <TableCell>
            <div>{{ endpoint.model }}</div>
            <div class="text-xs text-muted-foreground">
              {{ endpoint.measured ? "Measured" : "Unmeasured" }}
            </div>
          </TableCell>
          <TableCell>
            <div
              :class="
                endpoint.status === AiScanEndpointStatus.FAILING
                  ? 'text-destructive'
                  : ''
              "
            >
              {{ statusLabel(endpoint) }}
            </div>
            <div
              v-if="endpoint.status_error"
              class="max-w-xs text-xs text-muted-foreground"
            >
              {{ endpoint.status_error }}
            </div>
          </TableCell>
          <TableCell>
            {{
              formatShortDate(endpoint.checked_at, { time: true }) || "Never"
            }}
          </TableCell>
          <TableCell class="text-right">
            <div class="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                :disabled="testing !== null"
                @click="() => void test(endpoint)"
              >
                {{ testing === endpoint.id ? "Testing" : "Test connection" }}
              </Button>
              <Button
                v-if="isHosted(endpoint) && consentGiven(endpoint)"
                variant="ghost"
                size="sm"
                :aria-label="`Withdraw consent for ${endpoint.name}`"
                @click="askWithdraw(endpoint)"
              >
                Withdraw consent
              </Button>
              <Button
                v-else-if="isHosted(endpoint)"
                variant="outline"
                size="sm"
                :aria-label="`Give consent for ${endpoint.name}`"
                @click="askConsent(endpoint)"
              >
                {{
                  endpoint.consent_state === AiScanConsentState.NEEDS_RENEWAL
                    ? "Renew consent"
                    : "Give consent"
                }}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Edit ${endpoint.name}`"
                @click="openEdit(endpoint)"
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Delete ${endpoint.name}`"
                @click="askDelete(endpoint)"
              >
                Delete
              </Button>
            </div>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>

    <AiScanEndpointDialog
      v-model:open="dialogOpen"
      :org-id="props.orgId"
      :endpoint="editing"
      @saved="() => void load()"
    />

    <AlertDialog v-model:open="withdrawOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Withdraw consent for {{ toWithdraw?.name }}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            The endpoint is disabled and nothing more is sent to Anthropic.
            Active scans on it stop with "consent withdrawn" and keep their
            findings so far. Code already sent cannot be recalled: it stays
            under Anthropic's terms. Giving consent again re-enables the
            endpoint.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="consenting"
            @click="() => void confirmWithdraw()"
          >
            Withdraw consent
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog v-model:open="consentOpen">
      <DialogContent class="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{{ consentTitle }}</DialogTitle>
          <DialogDescription>
            Scans on this endpoint start again once you consent.
          </DialogDescription>
        </DialogHeader>
        <AiScanConsentForm
          v-if="toConsent && consentOpen"
          v-model:consent="consent"
          :org-id="props.orgId"
          :model="toConsent.model"
          :base-url="toConsent.base_url ?? ANTHROPIC_BASE_URL"
        />
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="consenting"
            @click="consentOpen = false"
          >
            Cancel
          </Button>
          <Button
            :disabled="!consent || consenting"
            @click="() => void confirmConsent()"
          >
            Consent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {{ toDelete?.name }}?</AlertDialogTitle>
          <AlertDialogDescription>
            Active scans on this endpoint stop with "endpoint no longer
            available". Their findings so far are kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            :disabled="deleting"
            @click="() => void confirmDelete()"
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
