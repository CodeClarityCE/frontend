<script setup lang="ts">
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
import { Spinner } from "@/shadcn/ui/spinner";
import { Textarea } from "@/shadcn/ui/textarea";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

import type { UpdateGroup, UpdateGroupBody } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

// Creates an update group, or edits the one given, from a name and package name patterns.
// A new group starts from the draft when given, such as a suggestion.
const props = defineProps<{
  orgId: string;
  group?: UpdateGroup | null;
  draft?: UpdateGroupBody | null;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ saved: [] }>();

const repository = new UpdatesRepository();
const id = useId();

const name = ref("");
const patterns = ref("");
const submitted = ref(false);
const busy = ref(false);
// The API's refusal, such as a package another group already claims.
const refusal = ref<string>();

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    const start = props.group ?? props.draft;
    name.value = start?.name ?? "";
    patterns.value = start?.patterns.join("\n") ?? "";
    submitted.value = false;
    refusal.value = undefined;
  },
  { immediate: true },
);

// One pattern per line or comma.
const patternList = computed(() =>
  patterns.value
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter((p) => p !== ""),
);
const nameError = computed(() =>
  name.value.trim() ? undefined : "A name is required",
);
const patternsError = computed(() => {
  if (patternList.value.length === 0) return "Add at least one pattern";
  return patternList.value.every((p) => /^[\w@/.*?-]+$/.test(p))
    ? undefined
    : "Patterns hold package name characters, * and ? only";
});
const shown = (error: string | undefined): string | undefined =>
  submitted.value ? error : undefined;

async function submit(): Promise<void> {
  submitted.value = true;
  refusal.value = undefined;
  if (nameError.value || patternsError.value || busy.value) return;
  busy.value = true;
  const data: UpdateGroupBody = {
    name: name.value.trim(),
    patterns: patternList.value,
  };
  try {
    if (props.group) {
      await repository.updateGroup({
        orgId: props.orgId,
        groupId: props.group.id,
        data,
        handleBusinessErrors: true,
        handleHTTPErrors: true,
      });
    } else {
      await repository.createGroup({
        orgId: props.orgId,
        data,
        handleBusinessErrors: true,
        handleHTTPErrors: true,
      });
    }
    successToast(`Update group ${data.name} saved`);
    open.value = false;
    emit("saved");
  } catch (err) {
    if (
      err instanceof BusinessLogicError &&
      (err.error_code === APIErrors.UpdateGroupOverlap ||
        err.error_code === APIErrors.UpdateGroupNameTaken)
    ) {
      refusal.value = err.error_message;
    } else {
      errorToast("The update group could not be saved");
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{{
          group ? `Edit ${group.name}` : "New update group"
        }}</DialogTitle>
        <DialogDescription>
          Packages whose names match a pattern appear as one row on the Updates
          page. A package belongs to one group only.
        </DialogDescription>
      </DialogHeader>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <div class="flex flex-col gap-2">
          <Label :for="`${id}-name`">Name</Label>
          <Input
            :id="`${id}-name`"
            v-model="name"
            autocomplete="off"
            maxlength="100"
            :aria-invalid="shown(nameError) ? true : undefined"
            :aria-describedby="
              shown(nameError) ? `${id}-name-error` : undefined
            "
          />
          <p
            v-if="shown(nameError)"
            :id="`${id}-name-error`"
            class="text-sm text-destructive"
          >
            {{ nameError }}
          </p>
        </div>
        <div class="flex flex-col gap-2">
          <Label :for="`${id}-patterns`">Package patterns</Label>
          <Textarea
            :id="`${id}-patterns`"
            v-model="patterns"
            rows="4"
            placeholder="eslint*&#10;@typescript-eslint/*"
            :aria-invalid="shown(patternsError) ? true : undefined"
            :aria-describedby="`${id}-patterns-hint${shown(patternsError) ? ` ${id}-patterns-error` : ''}`"
          />
          <p :id="`${id}-patterns-hint`" class="text-sm text-muted-foreground">
            One per line. * matches any characters, ? matches one.
          </p>
          <p
            v-if="shown(patternsError)"
            :id="`${id}-patterns-error`"
            class="text-sm text-destructive"
          >
            {{ patternsError }}
          </p>
        </div>
        <p v-if="refusal" role="alert" class="text-sm text-destructive">
          {{ refusal }}
        </p>
      </form>
      <DialogFooter class="gap-2">
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" :form="`${id}-form`" :disabled="busy">
          <Spinner v-if="busy" />
          Save group
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
