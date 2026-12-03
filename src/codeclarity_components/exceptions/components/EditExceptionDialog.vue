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
import { Spinner } from "@/shadcn/ui/spinner";
import { errorToast, successToast } from "@/utils/toasts";

import {
  expiryInstant,
  useExceptionFields,
} from "../composables/useExceptionFields";
import {
  type ExceptionEdit,
  ExceptionKind,
  type ExceptionView,
  KIND_TEXT,
} from "../exception.entity";
import { ExceptionsRepository } from "../exceptions.repository";

import ExceptionFields from "./ExceptionFields.vue";

// Changes an exception's statement, link and expiry; kind, scope and vulnerability stay.
const props = defineProps<{ orgId: string; exception: ExceptionView }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ edited: [] }>();

const repository = new ExceptionsRepository();
const id = useId();

const acceptedRisk = computed(
  () => props.exception.kind === ExceptionKind.AcceptedRisk,
);
const {
  statement,
  link,
  expires,
  earliest,
  latest,
  statementError,
  linkError,
  expiryError,
} = useExceptionFields(acceptedRisk);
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

// The expiry to send: unchanged dates keep their exact instant.
function expiryToSend(): string | null {
  if (!expires.value) return null;
  if (expires.value === dateOf(props.exception.expires_on)) {
    return props.exception.expires_on;
  }
  return expiryInstant(expires.value);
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
        <ExceptionFields
          :id="id"
          v-model:statement="statement"
          v-model:link="link"
          v-model:expires="expires"
          :expiry-required="acceptedRisk"
          :earliest="earliest"
          :latest="latest"
          :statement-error="shown(statementError)"
          :link-error="shown(linkError)"
          :expiry-error="shown(expiryError)"
        />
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
