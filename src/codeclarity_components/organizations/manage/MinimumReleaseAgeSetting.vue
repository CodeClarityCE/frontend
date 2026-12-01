<script setup lang="ts">
import { ref, watch } from "vue";

import { OrgRepository } from "@/codeclarity_components/organizations/organization.repository";
import { Button } from "@/shadcn/ui/button";
import { Input } from "@/shadcn/ui/input";
import { useAuthStore } from "@/stores/auth";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

// The days a version must have been published before the Updates list offers it.
const props = defineProps<{
  orgId: string;
  days: number;
}>();

const authStore = useAuthStore();
const orgRepo = new OrgRepository();

const value = ref(String(props.days));
const invalid = ref(false);
const saving = ref(false);
watch(
  () => props.days,
  (days) => (value.value = String(days)),
);

async function save(): Promise<void> {
  const days = Number(value.value);
  invalid.value =
    value.value === "" || !Number.isInteger(days) || days < 0 || days > 365;
  if (invalid.value || !authStore.getAuthenticated || saving.value) return;
  saving.value = true;
  try {
    await orgRepo.updateSettings({
      orgId: props.orgId,
      data: { minimum_release_age_days: days },
      handleBusinessErrors: true,
    });
    successToast(
      days === 0
        ? "Updates are now offered as soon as they are published"
        : `Updates are now offered ${days} days after they are published`,
    );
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
  <form
    class="flex flex-wrap items-end justify-between gap-6"
    novalidate
    @submit.prevent="() => void save()"
  >
    <div class="flex flex-col gap-1">
      <label
        for="org-minimum-release-age"
        class="font-medium text-foreground-strong"
      >
        Minimum release age (days)
      </label>
      <p
        id="org-minimum-release-age-hint"
        class="text-sm text-muted-foreground"
      >
        A newer version waits this long after it is published before Updates
        offers it. Projects can override it. Fix next never waits.
      </p>
      <p v-if="invalid" role="alert" class="text-sm text-destructive">
        Enter a whole number of days from 0 to 365.
      </p>
    </div>
    <div class="flex items-center gap-2">
      <Input
        id="org-minimum-release-age"
        v-model="value"
        type="number"
        min="0"
        max="365"
        step="1"
        class="w-24"
        aria-describedby="org-minimum-release-age-hint"
      />
      <Button type="submit" variant="outline" :disabled="saving">Save</Button>
    </div>
  </form>
</template>
