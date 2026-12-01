<script setup lang="ts">
import { Pause } from "@lucide/vue";
import { computed, ref, useId, watch } from "vue";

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
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

import { majorLine } from "../major-line";
import {
  type AvailableUpdate,
  HoldBoundKind,
  type NewUpdateHold,
  rowLabel,
} from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// Places a hold on a row's update of a package or whole update group, in one of its projects or in every project.
const props = defineProps<{ orgId: string; row: AvailableUpdate }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ placed: [] }>();

const repository = new UpdatesRepository();
const id = useId();

const EVERY_PROJECT = "every";
const scope = ref("");
const bound = ref<HoldBoundKind>(HoldBoundKind.Version);
const until = ref("");
const reason = ref("");
const link = ref("");
const submitted = ref(false);
const busy = ref(false);

const label = computed(() => rowLabel(props.row));
const group = computed(() => props.row.update_group_id);
// Each member's target, named by package in a group row.
const targets = (text: (version: string) => string): string =>
  props.row.members
    .map(
      (m) => `${group.value ? `${m.package} ` : ""}${text(m.target_version)}`,
    )
    .join(" or ");
const versionBound = computed(() => targets((v) => v));
const majorBound = computed(() => targets(majorLine));

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    scope.value = props.row.projects[0]?.project_id ?? EVERY_PROJECT;
    bound.value = HoldBoundKind.Version;
    until.value = "";
    reason.value = "";
    link.value = "";
    submitted.value = false;
  },
  { immediate: true },
);

// Tomorrow, the earliest date a date bound can take.
const tomorrow = computed(() => {
  const day = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return day.toISOString().slice(0, 10);
});

const reasonError = computed(() =>
  reason.value.trim() ? undefined : "A reason is required",
);
const untilError = computed(() =>
  bound.value === HoldBoundKind.Date && !until.value
    ? "Pick the date the hold ends"
    : undefined,
);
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

const shown = (error: string | undefined): string | undefined =>
  submitted.value ? error : undefined;

async function submit(): Promise<void> {
  submitted.value = true;
  if (reasonError.value || untilError.value || linkError.value || busy.value)
    return;
  busy.value = true;
  const member = props.row.members[0]!;
  const target = group.value
    ? {
        update_group_id: group.value,
        held_versions: props.row.members.map((m) => ({
          package: m.package,
          ecosystem: m.ecosystem,
          version: m.target_version,
        })),
      }
    : {
        package: member.package,
        ecosystem: member.ecosystem,
        held_version: member.target_version,
      };
  const data: NewUpdateHold = {
    ...target,
    bound_kind: bound.value,
    reason: reason.value.trim(),
    ...(scope.value === EVERY_PROJECT ? {} : { project_id: scope.value }),
    ...(bound.value === HoldBoundKind.Date
      ? { bound_date: new Date(`${until.value}T00:00:00`).toISOString() }
      : {}),
    ...(link.value.trim() ? { external_url: link.value.trim() } : {}),
  };
  try {
    await repository.placeHold({
      orgId: props.orgId,
      data,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`${label.value} is on hold`);
    open.value = false;
    emit("placed");
  } catch (err) {
    errorToast(
      err instanceof BusinessLogicError &&
        err.error_code === APIErrors.UpdateGroupMemberHold
        ? err.error_message
        : "The hold could not be placed",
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
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Hold {{ label }}</DialogTitle>
        <DialogDescription>
          The update moves to the Held tab until a version beyond the bound is
          published, the date passes, or someone lifts the hold.
        </DialogDescription>
      </DialogHeader>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col gap-2">
          <Label :for="`${id}-scope`">Where</Label>
          <NativeSelect :id="`${id}-scope`" v-model="scope">
            <NativeSelectOption
              v-for="p in row.projects"
              :key="p.project_id"
              :value="p.project_id"
            >
              In {{ p.project_name }} only
            </NativeSelectOption>
            <NativeSelectOption :value="EVERY_PROJECT">
              In every project of the organization
            </NativeSelectOption>
          </NativeSelect>
        </div>

        <fieldset class="flex flex-col gap-2">
          <legend :id="`${id}-bound`" class="mb-2 text-sm font-medium">
            Until
          </legend>
          <RadioGroup v-model="bound" :aria-labelledby="`${id}-bound`">
            <label :class="optionClass">
              <RadioGroupItem
                :value="HoldBoundKind.Version"
                :class="itemClass"
              />
              A version after {{ versionBound }} is published
            </label>
            <label :class="optionClass">
              <RadioGroupItem :value="HoldBoundKind.Major" :class="itemClass" />
              A version after the {{ majorBound }} line is published
            </label>
            <label :class="optionClass">
              <RadioGroupItem :value="HoldBoundKind.Date" :class="itemClass" />
              A date
            </label>
          </RadioGroup>
          <div
            v-if="bound === HoldBoundKind.Date"
            class="flex flex-col gap-2 pl-7"
          >
            <Label :for="`${id}-until`">End date</Label>
            <Input
              :id="`${id}-until`"
              v-model="until"
              type="date"
              :min="tomorrow"
              :aria-invalid="shown(untilError) ? true : undefined"
              :aria-describedby="
                shown(untilError) ? `${id}-until-error` : undefined
              "
            />
            <p
              v-if="shown(untilError)"
              :id="`${id}-until-error`"
              class="text-sm text-destructive"
            >
              {{ untilError }}
            </p>
          </div>
        </fieldset>

        <div class="flex flex-col gap-2">
          <Label :for="`${id}-reason`">Reason</Label>
          <Textarea
            :id="`${id}-reason`"
            v-model="reason"
            rows="3"
            placeholder="What breaks with this version"
            :aria-invalid="shown(reasonError) ? true : undefined"
            :aria-describedby="
              shown(reasonError) ? `${id}-reason-error` : undefined
            "
          />
          <p
            v-if="shown(reasonError)"
            :id="`${id}-reason-error`"
            class="text-sm text-destructive"
          >
            {{ reasonError }}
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
      </form>
      <DialogFooter class="gap-2">
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" :form="`${id}-form`" :disabled="busy">
          <Spinner v-if="busy" />
          <Pause v-else aria-hidden="true" />
          Place hold
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
