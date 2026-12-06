<script setup lang="ts">
import { computed, ref, watch } from "vue";

import {
  type AiScanEndpoint,
  type AiScanEndpointFields,
  AiScanEndpointKind,
  MIN_CONTEXT_LENGTH,
  type PreflightResult,
  preflightSummary,
} from "@/codeclarity_components/ai_scans/ai-scan-endpoint.entity";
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
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { successToast } from "@/utils/toasts";

// Adds an Ollama endpoint, or edits a saved one; Verify checks the values before saving.
const props = defineProps<{ orgId: string; endpoint: AiScanEndpoint | null }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<(e: "saved") => void>();

const repository = new AiScanEndpointsRepository();

const name = ref("");
const baseUrl = ref("");
const model = ref("");
const contextLength = ref(String(MIN_CONTEXT_LENGTH));
const maxScans = ref("1");
const result = ref<PreflightResult | null>(null);
const formError = ref<string | null>(null);
const busy = ref(false);

function reset(): void {
  const e = props.endpoint;
  name.value = e?.name ?? "";
  baseUrl.value = e?.base_url ?? "";
  model.value = e?.model ?? "";
  contextLength.value = String(e?.context_length ?? MIN_CONTEXT_LENGTH);
  maxScans.value = String(e?.max_concurrent_scans ?? 1);
  result.value = null;
  formError.value = null;
}
watch(open, (isOpen) => isOpen && reset(), { immediate: true });

const title = computed(() =>
  props.endpoint ? `Edit ${props.endpoint.name}` : "Add a model endpoint",
);

function fields(): AiScanEndpointFields | null {
  const ctx = Number(contextLength.value);
  const scans = Number(maxScans.value);
  if (!name.value.trim() || !baseUrl.value.trim() || !model.value.trim()) {
    formError.value = "Name, base URL and model tag are required.";
    return null;
  }
  if (!Number.isInteger(ctx) || ctx < MIN_CONTEXT_LENGTH) {
    formError.value = `The context length must be at least ${MIN_CONTEXT_LENGTH} tokens.`;
    return null;
  }
  if (!Number.isInteger(scans) || scans < 1 || scans > 16) {
    formError.value = "Scans at once must be a whole number from 1 to 16.";
    return null;
  }
  formError.value = null;
  return {
    name: name.value.trim(),
    kind: AiScanEndpointKind.OLLAMA,
    base_url: baseUrl.value.trim(),
    model: model.value.trim(),
    context_length: ctx,
    max_concurrent_scans: scans,
  };
}

function refusalText(err: unknown): string {
  if (
    err instanceof BusinessLogicError &&
    err.error_code === APIErrors.AiScanEndpointAddressNotAllowed
  ) {
    return "The base URL resolves to a private, loopback or link-local address. The operator can allow its host in AI_SCAN_ALLOWED_PRIVATE_HOSTS.";
  }
  if (
    err instanceof BusinessLogicError &&
    err.error_code === APIErrors.NotAuthorized
  ) {
    return "You do not have permission to change endpoints.";
  }
  return "The endpoint could not be saved.";
}

async function verify(): Promise<void> {
  const data = fields();
  if (!data || busy.value) return;
  busy.value = true;
  result.value = null;
  try {
    result.value = await repository.verify({
      orgId: props.orgId,
      data,
      handleBusinessErrors: true,
    });
  } catch (err) {
    formError.value = refusalText(err);
  } finally {
    busy.value = false;
  }
}

async function save(): Promise<void> {
  const data = fields();
  if (!data || busy.value) return;
  busy.value = true;
  try {
    if (props.endpoint) {
      await repository.update({
        orgId: props.orgId,
        endpointId: props.endpoint.id,
        data,
        handleBusinessErrors: true,
      });
      successToast(`${data.name} saved. Running scans keep their settings`);
    } else {
      await repository.create({
        orgId: props.orgId,
        data,
        handleBusinessErrors: true,
      });
      successToast(`${data.name} added`);
    }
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
    <DialogContent>
      <form
        class="flex flex-col gap-4"
        novalidate
        @submit.prevent="() => void save()"
      >
        <DialogHeader>
          <DialogTitle>{{ title }}</DialogTitle>
          <DialogDescription>
            An Ollama server whose model tag serves at least
            {{ MIN_CONTEXT_LENGTH }} tokens of context. Changes apply to new
            scans only.
          </DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-1.5">
          <label for="ai-endpoint-name" class="text-sm font-medium">Name</label>
          <Input id="ai-endpoint-name" v-model="name" maxlength="100" />
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="ai-endpoint-url" class="text-sm font-medium">
            Base URL
          </label>
          <Input
            id="ai-endpoint-url"
            v-model="baseUrl"
            type="url"
            placeholder="http://ollama.example:11434"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="ai-endpoint-model" class="text-sm font-medium">
            Model tag
          </label>
          <Input id="ai-endpoint-model" v-model="model" maxlength="200" />
        </div>
        <div class="flex flex-wrap gap-4">
          <div class="flex flex-col gap-1.5">
            <label for="ai-endpoint-context" class="text-sm font-medium">
              Context length (tokens)
            </label>
            <Input
              id="ai-endpoint-context"
              v-model="contextLength"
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
              v-model="maxScans"
              type="number"
              min="1"
              max="16"
              step="1"
              class="w-24"
            />
          </div>
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">
          {{ formError }}
        </p>
        <p
          v-else-if="result && !result.ok"
          role="alert"
          class="text-sm text-destructive"
        >
          {{ preflightSummary(result) }}
        </p>
        <p
          v-else-if="result"
          role="status"
          class="text-sm text-muted-foreground"
        >
          {{ preflightSummary(result) }}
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
          <Button type="submit" :disabled="busy">
            {{ busy ? "Working" : "Save" }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
