<script setup lang="ts">
import { ShieldCheck } from "@lucide/vue";
import { computed, ref, useId, watch } from "vue";

import { isOrgAdmin } from "@/codeclarity_components/organizations/organization.entity";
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
import { useUserStore } from "@/stores/user";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

import {
  type ExceptionJustification,
  ExceptionKind,
  JUSTIFICATION_TEXT,
  KIND_TEXT,
  type NewException,
} from "../exception.entity";
import { ACCEPTED_RISK_MAX_DAYS } from "../exception-rules";
import { ExceptionsRepository } from "../exceptions.repository";

/** What an exception is recorded from: a vulnerability instance, or a Fix next entry. */
export interface ExceptionTarget {
  vulnerability_id: string;
  package: string;
  /** Left out of the exception when undefined */
  ecosystem?: string | null;
  /** Null when not known, as on a Fix next entry */
  installed_version: string | null;
  /** The projects it may apply in; the only one is preselected */
  projects: { id: string; name: string }[];
}

// Records why a vulnerability needs no remediation; the kinds and scopes offered follow the user's role.
const props = defineProps<{ orgId: string; target: ExceptionTarget }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ created: [] }>();

const repository = new ExceptionsRepository();
const userStore = useUserStore();
const id = useId();

const STATEMENT_MAX = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ACCEPTED_RISK_DEFAULT_DAYS = 90;
// The scope value of an organization-wide exception.
const EVERY_PROJECT = "every";

// Admins also record accepted risks and organization-wide exceptions.
const admin = computed(
  () =>
    userStore.getDefaultOrg?.id === props.orgId &&
    isOrgAdmin(userStore.getDefaultOrg?.role),
);
const kinds = computed(() =>
  admin.value
    ? [
        ExceptionKind.NotAffected,
        ExceptionKind.FalsePositive,
        ExceptionKind.AcceptedRisk,
      ]
    : [ExceptionKind.NotAffected, ExceptionKind.FalsePositive],
);
// A scope is picked when there is more than one to pick from.
const pickScope = computed(
  () => admin.value || props.target.projects.length > 1,
);

// A date this many days from today, as a date input holds it.
const daysAhead = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

// How far the exception reaches within the project.
enum Narrowing {
  Version = "version",
  Package = "package",
  Vulnerability = "vulnerability",
}

const defaultNarrowing = (): Narrowing =>
  props.target.installed_version ? Narrowing.Version : Narrowing.Package;
const defaultScope = (): string =>
  props.target.projects.length === 1 ? props.target.projects[0]!.id : "";

const narrowing = ref<Narrowing>(defaultNarrowing());
const scope = ref(defaultScope());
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
    narrowing.value = defaultNarrowing();
    scope.value = defaultScope();
    kind.value = ExceptionKind.NotAffected;
    justification.value = "";
    statement.value = "";
    link.value = "";
    expires.value = "";
    submitted.value = false;
  },
  { immediate: true },
);

// An accepted risk always expires: it starts 90 days ahead, and leaving the kind drops that default.
watch(kind, (next, previous) => {
  const defaultExpiry = daysAhead(ACCEPTED_RISK_DEFAULT_DAYS);
  if (next === ExceptionKind.AcceptedRisk && !expires.value) {
    expires.value = defaultExpiry;
  } else if (
    previous === ExceptionKind.AcceptedRisk &&
    expires.value === defaultExpiry
  ) {
    expires.value = "";
  }
});

// Tomorrow, the earliest expiry date.
const tomorrow = computed(() => daysAhead(1));
const latestExpiry = computed(() =>
  kind.value === ExceptionKind.AcceptedRisk
    ? daysAhead(ACCEPTED_RISK_MAX_DAYS)
    : undefined,
);

const expiresLabel = computed(() =>
  kind.value === ExceptionKind.AcceptedRisk
    ? "Expires on"
    : "Expires on (optional)",
);

const scopeText = computed(() => {
  if (scope.value === EVERY_PROJECT)
    return "In every project of the organization.";
  const project = props.target.projects.find((p) => p.id === scope.value);
  return project ? `In ${project.name} only.` : "In the project you pick.";
});

const scopeError = computed(() =>
  scope.value ? undefined : "Pick where the exception applies",
);
const expiresError = computed(() => {
  if (kind.value !== ExceptionKind.AcceptedRisk) return undefined;
  if (!expires.value) return "An accepted risk needs an expiry";
  return latestExpiry.value && expires.value > latestExpiry.value
    ? `An accepted risk expires at most ${ACCEPTED_RISK_MAX_DAYS} days ahead`
    : undefined;
});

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
    scopeError.value ||
    justificationError.value ||
    statementError.value ||
    linkError.value ||
    expiresError.value ||
    busy.value
  )
    return;
  busy.value = true;
  const target = props.target;
  const data: NewException = {
    project_id: scope.value === EVERY_PROJECT ? null : scope.value,
    vulnerability_id: target.vulnerability_id,
    ...(narrowing.value === Narrowing.Vulnerability
      ? {}
      : {
          package: target.package,
          ...(target.ecosystem === undefined
            ? {}
            : { ecosystem: target.ecosystem }),
        }),
    ...(narrowing.value === Narrowing.Version && target.installed_version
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
  } catch (err) {
    errorToast(
      err instanceof BusinessLogicError &&
        err.error_code === APIErrors.ExceptionAlreadyExists
        ? err.error_message
        : "The exception could not be recorded",
    );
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
          {{ scopeText }} Matching instances leave the vulnerability lists, Fix
          next and the dashboard at once, and stay visible under "Show
          excepted".
        </DialogDescription>
      </DialogHeader>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <div v-if="pickScope" class="flex flex-col gap-2">
          <Label :for="`${id}-scope`">Scope</Label>
          <NativeSelect
            :id="`${id}-scope`"
            v-model="scope"
            :aria-invalid="shown(scopeError) ? true : undefined"
            :aria-describedby="
              shown(scopeError) ? `${id}-scope-error` : undefined
            "
          >
            <NativeSelectOption
              v-if="target.projects.length > 1"
              value=""
              disabled
            >
              Pick a project
            </NativeSelectOption>
            <NativeSelectOption
              v-for="project in target.projects"
              :key="project.id"
              :value="project.id"
            >
              {{ project.name }}
            </NativeSelectOption>
            <NativeSelectOption v-if="admin" :value="EVERY_PROJECT">
              Every project
            </NativeSelectOption>
          </NativeSelect>
          <p
            v-if="shown(scopeError)"
            :id="`${id}-scope-error`"
            class="text-sm text-destructive"
          >
            {{ scopeError }}
          </p>
        </div>

        <fieldset class="flex flex-col gap-2">
          <legend :id="`${id}-narrowing`" class="mb-2 text-sm font-medium">
            Applies to
          </legend>
          <RadioGroup v-model="narrowing" :aria-labelledby="`${id}-narrowing`">
            <label v-if="target.installed_version" :class="optionClass">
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
            <label v-for="k in kinds" :key="k" :class="optionClass">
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
          <Label :for="`${id}-expires`">{{ expiresLabel }}</Label>
          <Input
            :id="`${id}-expires`"
            v-model="expires"
            type="date"
            :min="tomorrow"
            :max="latestExpiry"
            :aria-invalid="shown(expiresError) ? true : undefined"
            :aria-describedby="
              shown(expiresError) ? `${id}-expires-error` : undefined
            "
          />
          <p
            v-if="shown(expiresError)"
            :id="`${id}-expires-error`"
            class="text-sm text-destructive"
          >
            {{ expiresError }}
          </p>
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
