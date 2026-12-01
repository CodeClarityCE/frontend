<script setup lang="ts">
import { ref, watch } from "vue";

import type { Project } from "@/codeclarity_components/projects/project.entity";
import { ProjectRepository } from "@/codeclarity_components/projects/project.repository";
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
import { useAuthStore } from "@/stores/auth";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

// A project's settings: its own minimum release age, or the organization's when empty.
const props = defineProps<{
  project: Project;
  orgId: string;
  /** The organization's minimum release age, shown as the fallback */
  orgDays?: number;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<(e: "changed") => void>();

const authStore = useAuthStore();
const repository = new ProjectRepository();

const initial = (): string =>
  props.project.minimum_release_age_days == null
    ? ""
    : String(props.project.minimum_release_age_days);
const value = ref(initial());
const invalid = ref(false);
const saving = ref(false);
watch(
  () => props.project,
  () => (value.value = initial()),
);

async function save(): Promise<void> {
  const text = String(value.value ?? "").trim();
  const days = text === "" ? null : Number(text);
  invalid.value =
    days !== null && (!Number.isInteger(days) || days < 0 || days > 365);
  if (invalid.value || !authStore.getAuthenticated || saving.value) return;
  saving.value = true;
  try {
    await repository.updateSettings({
      orgId: props.orgId,
      projectId: props.project.id,
      data: { minimum_release_age_days: days },
      handleBusinessErrors: true,
    });
    successToast(
      days === null
        ? `${props.project.name} now uses the organization's minimum release age`
        : `${props.project.name} now waits ${days} days for new versions`,
    );
    emit("changed");
    open.value = false;
  } catch (err) {
    errorToast(
      err instanceof BusinessLogicError &&
        err.error_code === APIErrors.NotAuthorized
        ? "You do not have permission to change this setting"
        : "The setting could not be saved",
    );
  } finally {
    saving.value = false;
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
          <DialogTitle>Settings of {{ project.name }}</DialogTitle>
          <DialogDescription>
            Settings that apply to this project only.
          </DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-1.5">
          <label
            for="project-minimum-release-age"
            class="font-medium text-foreground-strong"
          >
            Minimum release age (days)
          </label>
          <Input
            id="project-minimum-release-age"
            v-model="value"
            type="number"
            min="0"
            max="365"
            step="1"
            class="w-24"
            :placeholder="orgDays === undefined ? '' : String(orgDays)"
            aria-describedby="project-minimum-release-age-hint"
          />
          <p
            id="project-minimum-release-age-hint"
            class="text-sm text-muted-foreground"
          >
            How long a newer version waits after it is published before Updates
            offers it in this project. Leave empty to use the organization's
            age{{ orgDays === undefined ? "" : ` (${orgDays} days)` }}.
          </p>
          <p v-if="invalid" role="alert" class="text-sm text-destructive">
            Enter a whole number of days from 0 to 365, or leave it empty.
          </p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="saving"
            @click="open = false"
          >
            Cancel
          </Button>
          <Button type="submit" :disabled="saving">
            {{ saving ? "Saving" : "Save" }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
