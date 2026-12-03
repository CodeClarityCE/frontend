<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";

import { useSubmitErrors } from "@/codeclarity_components/updates/composables/useSubmitErrors";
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
import { Label } from "@/shadcn/ui/label";
import { Spinner } from "@/shadcn/ui/spinner";
import { Textarea } from "@/shadcn/ui/textarea";
import { errorToast, successToast } from "@/utils/toasts";

import {
  type ExceptionEdit,
  ExceptionKind,
  type ExceptionView,
  KIND_TEXT,
} from "../exception.entity";
import { ACCEPTED_RISK_MAX_DAYS } from "../exception-rules";
import { ExceptionsRepository } from "../exceptions.repository";

// Changes an exception's statement, link and expiry; kind, scope and vulnerability stay.
const props = defineProps<{ orgId: string; exception: ExceptionView }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ edited: [] }>();

const repository = new ExceptionsRepository();
const id = useId();

const STATEMENT_MAX = 2000;
const DAY = 24 * 60 * 60 * 1000;

const statement = ref("");
const link = ref("");
const expires = ref("");
const { submitted, shown } = useSubmitErrors();
const busy = ref(false);

// The date an ISO expiry falls on, as the date input shows it.
const dateOf = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    statement.value = props.exception.statement;
    link.value = props.exception.external_url ?? "";
    expires.value = dateOf(props.exception.expires_on);
    submitted.value = false;
  },
  { immediate: true },
);

const acceptedRisk = computed(
  () => props.exception.kind === ExceptionKind.AcceptedRisk,
);
const day = (offset: number): string =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const tomorrow = computed(() => day(1));
const latest = computed(() =>
  acceptedRisk.value ? day(ACCEPTED_RISK_MAX_DAYS) : undefined,
);

const statementError = computed(() => {
  const value = statement.value.trim();
  if (!value) return "A statement is required";
  return value.length > STATEMENT_MAX
    ? `Keep the statement to ${STATEMENT_MAX} characters`
    : undefined;
});
const linkError = computed(() => {
  const value = link.value.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? undefined
      : "Enter an http or https link";
  } catch {
    return "Enter an http or https link";
  }
});
const expiryError = computed(() => {
  if (!expires.value) {
    return acceptedRisk.value ? "An accepted risk needs an expiry" : undefined;
  }
  if (expires.value < tomorrow.value) return "Pick a date after today";
  return latest.value && expires.value > latest.value
    ? `At most ${ACCEPTED_RISK_MAX_DAYS} days ahead for an accepted risk`
    : undefined;
});

// The expiry to send: unchanged dates keep their exact instant.
function expiryToSend(): string | null {
  if (!expires.value) return null;
  if (expires.value === dateOf(props.exception.expires_on)) {
    return props.exception.expires_on;
  }
  return new Date(`${expires.value}T00:00:00`).toISOString();
}

async function submit(): Promise<void> {
  submitted.value = true;
  if (
    statementError.value ||
    linkError.value ||
    expiryError.value ||
    busy.value
  )
    return;
  busy.value = true;
  const data: ExceptionEdit = {
    statement: statement.value.trim(),
    external_url: link.value.trim() || null,
    expires_on: expiryToSend(),
  };
  try {
    await repository.editException({
      orgId: props.orgId,
      exceptionId: props.exception.id,
      data,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`Exception for ${props.exception.vulnerability_id} saved`);
    open.value = false;
    emit("edited");
  } catch {
    errorToast("The exception could not be saved");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>
          Edit the exception for {{ exception.vulnerability_id }}
        </DialogTitle>
        <DialogDescription>
          {{ KIND_TEXT[exception.kind] }}
          {{
            exception.project_name
              ? `in ${exception.project_name}`
              : "in every project"
          }}. The kind, scope and vulnerability cannot change.
        </DialogDescription>
      </DialogHeader>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col gap-2">
          <Label :for="`${id}-statement`">Statement</Label>
          <Textarea
            :id="`${id}-statement`"
            v-model="statement"
            rows="3"
            :maxlength="STATEMENT_MAX"
            :aria-invalid="shown(statementError) ? true : undefined"
            :aria-describedby="
              shown(statementError) ? `${id}-statement-error` : undefined
            "
          />
          <p
            v-if="shown(statementError)"
            :id="`${id}-statement-error`"
            class="text-sm text-destructive"
          >
            {{ statementError }}
          </p>
        </div>

        <div class="flex flex-col gap-2">
          <Label :for="`${id}-link`">Issue link (optional)</Label>
          <Input
            :id="`${id}-link`"
            v-model="link"
            type="url"
            autocomplete="off"
            placeholder="https://"
            :aria-invalid="shown(linkError) ? true : undefined"
            :aria-describedby="
              shown(linkError) ? `${id}-link-error` : undefined
            "
          />
          <p
            v-if="shown(linkError)"
            :id="`${id}-link-error`"
            class="text-sm text-destructive"
          >
            {{ linkError }}
          </p>
        </div>

        <div class="flex flex-col gap-2">
          <Label :for="`${id}-expires`">
            Expires on{{ acceptedRisk ? "" : " (optional)" }}
          </Label>
          <Input
            :id="`${id}-expires`"
            v-model="expires"
            type="date"
            :min="tomorrow"
            :max="latest"
            :aria-invalid="shown(expiryError) ? true : undefined"
            :aria-describedby="
              shown(expiryError) ? `${id}-expires-error` : undefined
            "
          />
          <p
            v-if="shown(expiryError)"
            :id="`${id}-expires-error`"
            class="text-sm text-destructive"
          >
            {{ expiryError }}
          </p>
        </div>
      </form>
      <DialogFooter class="gap-2">
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" :form="`${id}-form`" :disabled="busy">
          <Spinner v-if="busy" />
          Save
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
