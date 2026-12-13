<script setup lang="ts">
import { ref, watch } from "vue";

import { OrgRepository } from "@/codeclarity_components/organizations/organization.repository";
import { Switch } from "@/shadcn/ui/switch";
import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

import AiScanEndpoints from "./AiScanEndpoints.vue";

// The organization's AI scans switch; switching off cancels queued scans.
const props = defineProps<{ orgId: string; enabled: boolean }>();

const authStore = useAuthStore();
const userStore = useUserStore();
const orgRepo = new OrgRepository();

const on = ref(props.enabled);
const saving = ref(false);
watch(
  () => props.enabled,
  (enabled) => (on.value = enabled),
);

async function toggle(enabled: boolean): Promise<void> {
  if (!authStore.getAuthenticated || saving.value) return;
  on.value = enabled;
  saving.value = true;
  try {
    await orgRepo.updateSettings({
      orgId: props.orgId,
      data: { ai_scans_enabled: enabled },
      handleBusinessErrors: true,
    });
    // The project page reads the switch from the default organization.
    const current = userStore.getDefaultOrg;
    if (current?.id === props.orgId) {
      userStore.setDefaultOrg({ ...current, ai_scans_enabled: enabled });
    }
    successToast(
      enabled
        ? "AI scans are on"
        : "AI scans are off. Queued scans were cancelled",
    );
  } catch (err) {
    on.value = !enabled;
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
  <div class="flex flex-col gap-6">
    <div class="flex items-center justify-between gap-6">
      <div class="flex flex-col gap-1">
        <label for="org-ai-scans" class="font-medium text-foreground-strong">
          Turn on AI scans
        </label>
        <p id="org-ai-scans-hint" class="text-sm text-muted-foreground">
          A model reads a project's source and reports suspected flaws.
          Moderators and up start scans. Switching off cancels queued scans;
          running ones finish or can be stopped.
        </p>
      </div>
      <Switch
        id="org-ai-scans"
        :model-value="on"
        :disabled="saving"
        aria-describedby="org-ai-scans-hint"
        @update:model-value="toggle($event)"
      />
    </div>
    <AiScanEndpoints :org-id="props.orgId" />
  </div>
</template>
