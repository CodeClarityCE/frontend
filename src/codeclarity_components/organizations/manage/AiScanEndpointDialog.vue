<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { needsConsent } from "@/codeclarity_components/ai_scans/ai-scan-consent";
import {
  type AiScanEndpoint,
  type AiScanEndpointFields,
  AiScanEndpointKind,
  ANTHROPIC_BASE_URL,
  type AnthropicPrices,
  isHosted,
  MIN_CONTEXT_LENGTH,
  type PreflightResult,
  preflightSummary,
} from "@/codeclarity_components/ai_scans/ai-scan-endpoint.entity";
import {
  endpointFields,
  type EndpointForm,
  pricesForm,
} from "@/codeclarity_components/ai_scans/ai-scan-endpoint-form";
import { AiScanEndpointsRepository } from "@/codeclarity_components/ai_scans/ai-scan-endpoints.repository";
import { Button } from "@/shadcn/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/ui/dialog";
import { Input } from "@/shadcn/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { logger } from "@/utils/logger";
import { successToast } from "@/utils/toasts";

import AiScanConsentForm from "./AiScanConsentForm.vue";

// Adds an Ollama or Anthropic endpoint, or edits a saved one; Verify checks the values before saving.
// Saving a new hosted endpoint, or re-pointing one, first shows the consent screen.
const props = defineProps<{ orgId: string; endpoint: AiScanEndpoint | null }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<(e: "saved") => void>();

const repository = new AiScanEndpointsRepository();

const PRICE_LABELS = {
  input: "Input",
  output: "Output",
  cache_write: "Cache write (1 h)",
  cache_read: "Cache read",
} as const;

const form = ref<EndpointForm>(blankForm(null));
const shipped = ref<AnthropicPrices | null>(null);
const result = ref<PreflightResult | null>(null);
const formError = ref<string | null>(null);
const busy = ref(false);
// Shown once a save needs consent; holds the consent once its checkbox is ticked.
const consentStep = ref(false);
const consent = ref<{ authorized: boolean; text_version: number } | null>(null);

const hosted = computed(() => isHosted(form.value));
const knownModel = computed(
  () => shipped.value?.models[form.value.model.trim()] !== undefined,
);

function blankForm(e: AiScanEndpoint | null): EndpointForm {
  return {
    kind: e?.kind ?? AiScanEndpointKind.OLLAMA,
    name: e?.name ?? "",
    baseUrl: e?.base_url ?? "",
    model: e?.model ?? "",
    contextLength: String(e?.context_length ?? MIN_CONTEXT_LENGTH),
    maxScans: String(e?.max_concurrent_scans ?? 1),
    apiKey: "",
    prices: pricesForm(e?.price_table),
    maxCost:
      e?.max_cost_per_scan_usd === null ||
      e?.max_cost_per_scan_usd === undefined
        ? ""
        : String(e.max_cost_per_scan_usd),
  };
}

async function loadPrices(): Promise<void> {
  if (shipped.value) return;
  try {
    shipped.value = await repository.anthropicPrices({ orgId: props.orgId });
  } catch (err) {
    // The form still works; the ADMIN types the prices.
    logger.warn("Could not load the shipped Anthropic prices", {
      component: "AiScanEndpointDialog",
      organizationId: props.orgId,
      stack: err instanceof Error ? err.stack : undefined,
    });
  }
}

// Fills the model, prices and concurrency an Anthropic endpoint starts with.
function prefillHosted(): void {
  const f = form.value;
  if (!f.model.trim() || f.model === props.endpoint?.model) {
    f.model = props.endpoint?.model ?? shipped.value?.default_model ?? "";
  }
  if (!props.endpoint) f.maxScans = "4";
  prefillPrices();
}

// A known model takes its shipped prices unless the ADMIN already typed some.
function prefillPrices(): void {
  const table = shipped.value?.models[form.value.model.trim()];
  const empty = Object.values(form.value.prices).every((p) => p === "");
  if (table && empty) form.value.prices = pricesForm(table);
}

function reset(): void {
  form.value = blankForm(props.endpoint);
  result.value = null;
  formError.value = null;
  consentStep.value = false;
}

// The consent covers the values it was shown for, so a change asks again.
watch(
  () => [form.value.kind, form.value.model, form.value.baseUrl],
  () => (consentStep.value = false),
);

// The consent screen names the base URL being saved.
const consentBaseUrl = computed(
  () => form.value.baseUrl.trim() || ANTHROPIC_BASE_URL,
);
watch(open, (isOpen) => isOpen && reset(), { immediate: true });
watch(
  () => form.value.kind,
  async (kind, before) => {
    // A base URL typed for the other kind does not carry over.
    if (before !== undefined && kind !== before) {
      form.value.baseUrl =
        props.endpoint?.kind === kind ? (props.endpoint.base_url ?? "") : "";
    }
    if (!isHosted({ kind })) {
      if (before === AiScanEndpointKind.ANTHROPIC && !props.endpoint) {
        form.value.maxScans = "1";
      }
      return;
    }
    await loadPrices();
    prefillHosted();
  },
  { immediate: true },
);

const title = computed(() =>
  props.endpoint ? `Edit ${props.endpoint.name}` : "Add a model endpoint",
);

function fields(): AiScanEndpointFields | null {
  const built = endpointFields(
    form.value,
    props.endpoint !== null,
    props.endpoint?.base_url ?? null,
  );
  if ("error" in built) {
    formError.value = built.error;
    return null;
  }
  formError.value = null;
  return built.data;
}

function refusalText(err: unknown): string {
  if (!(err instanceof BusinessLogicError)) {
    return "The endpoint could not be saved.";
  }
  switch (err.error_code) {
    case APIErrors.AiScanEndpointAddressNotAllowed:
      return "The base URL resolves to a private, loopback or link-local address. The operator can allow its host in AI_SCAN_ALLOWED_PRIVATE_HOSTS.";
    case APIErrors.NotAuthorized:
      return "You do not have permission to change endpoints.";
    case APIErrors.AiScanPriceTableRequired:
      return "There are no shipped prices for this model: enter its price table.";
    case APIErrors.AiScanEndpointConsentMissing:
      return "Saving this hosted endpoint needs your consent: tick the checkbox.";
    case APIErrors.AiScanConsentOutdated:
      return "The consent text changed meanwhile: read it again and consent.";
    case APIErrors.AiScanSecretsUnavailable:
      return "The key cannot be stored: the operator has not set SECRETS_ENCRYPTION_KEY.";
    default:
      return "The endpoint could not be saved.";
  }
}

async function verify(): Promise<void> {
  const data = fields();
  if (!data || busy.value) return;
  busy.value = true;
  result.value = null;
  try {
    // Editing with no key typed: the API checks with the stored key.
    const withKey =
      hosted.value && !data.api_key && props.endpoint
        ? { ...data, endpoint_id: props.endpoint.id }
        : data;
    result.value = await repository.verify({
      orgId: props.orgId,
      data: withKey,
      handleBusinessErrors: true,
    });
  } catch (err) {
    formError.value = refusalText(err);
  } finally {
    busy.value = false;
  }
}

async function save(): Promise<void> {
  const built = fields();
  if (!built || busy.value) return;
  let data = built;
  if (needsConsent(props.endpoint, built)) {
    if (!consentStep.value) {
      consentStep.value = true;
      return;
    }
    if (!consent.value) {
      formError.value = "Tick the checkbox to consent, or cancel.";
      return;
    }
    data = { ...built, consent: consent.value };
  }
  busy.value = true;
  try {
    if (props.endpoint) {
      await repository.update({
        orgId: props.orgId,
        endpointId: props.endpoint.id,
        data,
        handleBusinessErrors: true,
      });
      successToast(
        data.api_key
          ? `${data.name} saved. Running scans use the new key at their next request`
          : `${data.name} saved. Running scans keep their settings`,
      );
    } else {
      await repository.create({
        orgId: props.orgId,
        data,
        handleBusinessErrors: true,
      });
      successToast(`${data.name} added`);
    }
    form.value.apiKey = "";
    emit("saved");
    open.value = false;
  } catch (err) {
    formError.value = refusalText(err);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto">
      <form
        class="flex flex-col gap-4"
        novalidate
        @submit.prevent="() => void save()"
      >
        <DialogHeader>
          <DialogTitle>{{ title }}</DialogTitle>
          <DialogDescription v-if="hosted">
            The Anthropic API runs the model; scans send your source code to
            Anthropic. Each scan stops at its maximum cost. Changes apply to new
            scans only, except a replaced key.
          </DialogDescription>
          <DialogDescription v-else>
            An Ollama server whose model tag serves at least
            {{ MIN_CONTEXT_LENGTH }} tokens of context. Changes apply to new
            scans only.
          </DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-1.5">
          <label for="ai-endpoint-kind" class="text-sm font-medium">Kind</label>
          <NativeSelect
            id="ai-endpoint-kind"
            v-model="form.kind"
            wrapper-class="w-full"
          >
            <NativeSelectOption :value="AiScanEndpointKind.OLLAMA">
              Ollama (local)
            </NativeSelectOption>
            <NativeSelectOption :value="AiScanEndpointKind.ANTHROPIC">
              Anthropic (hosted)
            </NativeSelectOption>
          </NativeSelect>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="ai-endpoint-name" class="text-sm font-medium">Name</label>
          <Input id="ai-endpoint-name" v-model="form.name" maxlength="100" />
        </div>
        <template v-if="hosted">
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-model" class="text-sm font-medium">
              Model
            </label>
            <Input
              id="ai-endpoint-model"
              v-model="form.model"
              maxlength="200"
              @change="prefillPrices"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-url" class="text-sm font-medium">
              Base URL (optional)
            </label>
            <Input
              id="ai-endpoint-url"
              v-model="form.baseUrl"
              type="url"
              :placeholder="ANTHROPIC_BASE_URL"
            />
            <p class="text-xs text-muted-foreground">
              Leave empty for Anthropic's API; set it to route through an egress
              proxy.
            </p>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-key" class="text-sm font-medium">
              API key
            </label>
            <Input
              id="ai-endpoint-key"
              v-model="form.apiKey"
              type="password"
              autocomplete="off"
              maxlength="500"
              :placeholder="
                props.endpoint?.api_key_last4
                  ? `Ends in ${props.endpoint.api_key_last4}; leave empty to keep it`
                  : undefined
              "
            />
            <p class="text-xs text-muted-foreground">
              Stored encrypted and never shown again, except its last 4
              characters.
            </p>
          </div>
          <fieldset class="flex flex-col gap-1.5">
            <legend class="text-sm font-medium">
              Prices (USD per million tokens)
            </legend>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div
                v-for="(label, key) in PRICE_LABELS"
                :key="key"
                class="flex flex-col gap-1"
              >
                <label
                  :for="`ai-endpoint-price-${key}`"
                  class="text-xs text-muted-foreground"
                >
                  {{ label }}
                </label>
                <Input
                  :id="`ai-endpoint-price-${key}`"
                  v-model="form.prices[key]"
                  type="number"
                  min="0"
                  step="any"
                />
              </div>
            </div>
            <p class="text-xs text-muted-foreground">
              {{
                knownModel
                  ? "Prefilled with list prices: check your contract pricing."
                  : "No shipped prices for this model: enter your contract pricing."
              }}
            </p>
          </fieldset>
          <div class="flex flex-wrap gap-4">
            <div class="flex flex-col gap-1.5">
              <label for="ai-endpoint-cost" class="text-sm font-medium">
                Maximum cost per scan (USD)
              </label>
              <Input
                id="ai-endpoint-cost"
                v-model="form.maxCost"
                type="number"
                min="0.01"
                step="any"
                class="w-36"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="ai-endpoint-scans" class="text-sm font-medium">
                Scans at once
              </label>
              <Input
                id="ai-endpoint-scans"
                v-model="form.maxScans"
                type="number"
                min="1"
                max="16"
                step="1"
                class="w-24"
              />
            </div>
          </div>
        </template>
        <template v-else>
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-url" class="text-sm font-medium">
              Base URL
            </label>
            <Input
              id="ai-endpoint-url"
              v-model="form.baseUrl"
              type="url"
              placeholder="http://ollama.example:11434"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-model" class="text-sm font-medium">
              Model tag
            </label>
            <Input
              id="ai-endpoint-model"
              v-model="form.model"
              maxlength="200"
            />
          </div>
          <div class="flex flex-wrap gap-4">
            <div class="flex flex-col gap-1.5">
              <label for="ai-endpoint-context" class="text-sm font-medium">
                Context length (tokens)
              </label>
              <Input
                id="ai-endpoint-context"
                v-model="form.contextLength"
                type="number"
                :min="MIN_CONTEXT_LENGTH"
                step="1"
                class="w-36"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="ai-endpoint-scans" class="text-sm font-medium">
                Scans at once
              </label>
              <Input
                id="ai-endpoint-scans"
                v-model="form.maxScans"
                type="number"
                min="1"
                max="16"
                step="1"
                class="w-24"
              />
            </div>
          </div>
        </template>
        <AiScanConsentForm
          v-if="consentStep && hosted"
          v-model:consent="consent"
          :org-id="props.orgId"
          :model="form.model.trim()"
          :base-url="consentBaseUrl"
        />
        <p v-if="formError" role="alert" class="text-sm text-destructive">
          {{ formError }}
        </p>
        <p
          v-else-if="result && !result.ok"
          role="alert"
          class="text-sm text-destructive"
        >
          {{ preflightSummary(result, form.kind) }}
        </p>
        <p
          v-else-if="result"
          role="status"
          class="text-sm text-muted-foreground"
        >
          {{ preflightSummary(result, form.kind) }}
        </p>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="busy"
            @click="() => void verify()"
          >
            Verify
          </Button>
          <Button type="submit" :disabled="busy || (consentStep && !consent)">
            {{ busy ? "Working" : consentStep ? "Consent and save" : "Save" }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
