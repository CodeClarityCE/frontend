<script setup lang="ts">
import { ref, watch } from "vue";

import type { Project } from "@/codeclarity_components/projects/project.entity";
import { ProjectRepository } from "@/codeclarity_components/projects/project.repository";
import {
  parseReleaseAge,
  releaseAgeSaveError,
} from "@/codeclarity_components/updates/release-age";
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
import { Switch } from "@/shadcn/ui/switch";
import { useAuthStore } from "@/stores/auth";
import { errorToast, successToast } from "@/utils/toasts";

// A project's settings: its own minimum release age, or the organization's when empty, and
// whether its AI scans may run on hosted endpoints.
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
const allowsHosted = (): boolean =>
  props.project.allow_hosted_ai_scans !== false;
const value = ref(initial());
const allowHosted = ref(allowsHosted());
const invalid = ref(false);
const saving = ref(false);
watch(
  () => props.project,
  () => {
    value.value = initial();
    allowHosted.value = allowsHosted();
  },
);

async function save(): Promise<void> {
  const days = parseReleaseAge(value.value);
  invalid.value = Number.isNaN(days);
  if (invalid.value || !authStore.getAuthenticated || saving.value) return;
  saving.value = true;
  const hostedChanged = allowHosted.value !== allowsHosted();
  try {
    await repository.updateSettings({
      orgId: props.orgId,
      projectId: props.project.id,
      data: {
        minimum_release_age_days: days,
        ...(hostedChanged ? { allow_hosted_ai_scans: allowHosted.value } : {}),
      },
      handleBusinessErrors: true,
    });
    if (hostedChanged) {
      successToast(
        allowHosted.value
          ? `AI scans of ${props.project.name} may run on hosted endpoints`
          : `AI scans of ${props.project.name} stay on local endpoints`,
      );
    } else {
      successToast(
        days === null
          ? `${props.project.name} now uses the organization's minimum release age`
          : `${props.project.name} now waits ${days} days for new versions`,
      );
    }
    emit("changed");
    open.value = false;
  } catch (err) {
    errorToast(releaseAgeSaveError(err));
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
          <DialogTitle>Settings for {{ project.name }}</DialogTitle>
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
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-3">
            <Switch
              id="project-allow-hosted-ai-scans"
              v-model="allowHosted"
              :disabled="saving"
              aria-describedby="project-allow-hosted-ai-scans-hint"
            />
            <label
              for="project-allow-hosted-ai-scans"
              class="font-medium text-foreground-strong"
            >
              Allow AI scans on hosted endpoints
            </label>
          </div>
          <p
            id="project-allow-hosted-ai-scans-hint"
            class="text-sm text-muted-foreground"
          >
            Off keeps this project's AI scans on local endpoints and stops its
            active scans on hosted ones.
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
