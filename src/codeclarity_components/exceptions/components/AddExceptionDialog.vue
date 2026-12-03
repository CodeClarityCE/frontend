<script setup lang="ts">
import { ShieldCheck } from "@lucide/vue";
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
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { RadioGroup, RadioGroupItem } from "@/shadcn/ui/radio-group";
import { Spinner } from "@/shadcn/ui/spinner";
import { Textarea } from "@/shadcn/ui/textarea";
import { errorToast, successToast } from "@/utils/toasts";

import {
  type ExceptionJustification,
  ExceptionKind,
  JUSTIFICATION_TEXT,
  KIND_TEXT,
  type NewException,
} from "../exception.entity";
import { ExceptionsRepository } from "../exceptions.repository";

/** The vulnerability instance an exception is recorded from. */
export interface ExceptionTarget {
  vulnerability_id: string;
  package: string;
  ecosystem: string | null;
  installed_version: string;
  project_id: string;
  project_name: string;
}

// Records that a project is not affected by an instance's vulnerability, or that it is a false positive.
const props = defineProps<{ orgId: string; target: ExceptionTarget }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ created: [] }>();

const repository = new ExceptionsRepository();
const id = useId();

const STATEMENT_MAX = 2000;
const KINDS = [ExceptionKind.NotAffected, ExceptionKind.FalsePositive];

// How far the exception reaches within the project.
enum Narrowing {
  Version = "version",
  Package = "package",
  Vulnerability = "vulnerability",
}

const narrowing = ref<Narrowing>(Narrowing.Version);
const kind = ref<ExceptionKind>(ExceptionKind.NotAffected);
const justification = ref("");
const statement = ref("");
const link = ref("");
const expires = ref("");
const { submitted, shown } = useSubmitErrors();
const busy = ref(false);

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    narrowing.value = Narrowing.Version;
    kind.value = ExceptionKind.NotAffected;
    justification.value = "";
    statement.value = "";
    link.value = "";
    expires.value = "";
    submitted.value = false;
  },
  { immediate: true },
);

// Tomorrow, the earliest expiry date.
const tomorrow = computed(() =>
  new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
);

const justificationError = computed(() =>
  kind.value === ExceptionKind.NotAffected && !justification.value
    ? "Pick why the project is not affected"
    : undefined,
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

async function submit(): Promise<void> {
  submitted.value = true;
  if (
    justificationError.value ||
    statementError.value ||
    linkError.value ||
    busy.value
  )
    return;
  busy.value = true;
  const target = props.target;
  const data: NewException = {
    project_id: target.project_id,
    vulnerability_id: target.vulnerability_id,
    ...(narrowing.value === Narrowing.Vulnerability
      ? {}
      : { package: target.package, ecosystem: target.ecosystem }),
    ...(narrowing.value === Narrowing.Version
      ? { version: target.installed_version }
      : {}),
    kind: kind.value,
    ...(kind.value === ExceptionKind.NotAffected
      ? { justification: justification.value as ExceptionJustification }
      : {}),
    statement: statement.value.trim(),
    ...(link.value.trim() ? { external_url: link.value.trim() } : {}),
    ...(expires.value
      ? { expires_on: new Date(`${expires.value}T00:00:00`).toISOString() }
      : {}),
  };
  try {
    await repository.createException({
      orgId: props.orgId,
      data,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`Exception recorded for ${target.vulnerability_id}`);
    open.value = false;
    emit("created");
  } catch {
    errorToast("The exception could not be recorded");
  } finally {
    busy.value = false;
  }
}

const itemClass =
  "mt-0.5 border-muted-foreground focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=checked]:border-foreground-strong";
const optionClass = "flex cursor-pointer items-start gap-3 text-sm";
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle
          >Add an exception for {{ target.vulnerability_id }}</DialogTitle
        >
        <DialogDescription>
          In {{ target.project_name }} only. Matching instances leave the
          vulnerability lists, Fix next and the dashboard at once, and stay
          visible under "Show excepted".
        </DialogDescription>
      </DialogHeader>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <fieldset class="flex flex-col gap-2">
          <legend :id="`${id}-narrowing`" class="mb-2 text-sm font-medium">
            Applies to
          </legend>
          <RadioGroup v-model="narrowing" :aria-labelledby="`${id}-narrowing`">
            <label :class="optionClass">
              <RadioGroupItem :value="Narrowing.Version" :class="itemClass" />
              {{ target.package }} {{ target.installed_version }} only
            </label>
            <label :class="optionClass">
              <RadioGroupItem :value="Narrowing.Package" :class="itemClass" />
              Every version of {{ target.package }}
            </label>
            <label :class="optionClass">
              <RadioGroupItem
                :value="Narrowing.Vulnerability"
                :class="itemClass"
              />
              Every package
            </label>
          </RadioGroup>
        </fieldset>

        <fieldset class="flex flex-col gap-2">
          <legend :id="`${id}-kind`" class="mb-2 text-sm font-medium">
            Decision
          </legend>
          <RadioGroup v-model="kind" :aria-labelledby="`${id}-kind`">
            <label v-for="k in KINDS" :key="k" :class="optionClass">
              <RadioGroupItem :value="k" :class="itemClass" />
              {{ KIND_TEXT[k] }}
            </label>
          </RadioGroup>
        </fieldset>

        <div
          v-if="kind === ExceptionKind.NotAffected"
          class="flex flex-col gap-2"
        >
          <Label :for="`${id}-justification`">Justification</Label>
          <NativeSelect
            :id="`${id}-justification`"
            v-model="justification"
            :aria-invalid="shown(justificationError) ? true : undefined"
            :aria-describedby="
              shown(justificationError)
                ? `${id}-justification-error`
                : undefined
            "
          >
            <NativeSelectOption value="" disabled>
              Pick a justification
            </NativeSelectOption>
            <NativeSelectOption
              v-for="(text, value) in JUSTIFICATION_TEXT"
              :key="value"
              :value="value"
            >
              {{ text }}
            </NativeSelectOption>
          </NativeSelect>
          <p
            v-if="shown(justificationError)"
            :id="`${id}-justification-error`"
            class="text-sm text-destructive"
          >
            {{ justificationError }}
          </p>
        </div>

        <div class="flex flex-col gap-2">
          <Label :for="`${id}-statement`">Statement</Label>
          <Textarea
            :id="`${id}-statement`"
            v-model="statement"
            rows="3"
            :maxlength="STATEMENT_MAX"
            placeholder="Why this needs no remediation"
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
          <Label :for="`${id}-expires`">Expires on (optional)</Label>
          <Input
            :id="`${id}-expires`"
            v-model="expires"
            type="date"
            :min="tomorrow"
          />
        </div>
      </form>
      <DialogFooter class="gap-2">
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" :form="`${id}-form`" :disabled="busy">
          <Spinner v-if="busy" />
          <ShieldCheck v-else aria-hidden="true" />
          Add exception
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
