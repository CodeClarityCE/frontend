<script setup lang="ts">
import { ArrowLeft, Settings2 } from "@lucide/vue";
import {
  type AsyncComponentLoader,
  type Component,
  computed,
  defineAsyncComponent,
  ref,
  watch,
} from "vue";
import { RouterLink } from "vue-router";

import { PageHeading } from "@/base_components/page";
import AiScansSection from "@/codeclarity_components/ai_scans/AiScansSection.vue";
import { isOrgAdmin } from "@/codeclarity_components/organizations/organization.entity";
import type { Project } from "@/codeclarity_components/projects/project.entity";
import { ProjectRepository } from "@/codeclarity_components/projects/project.repository";
import VexExportMenu from "@/codeclarity_components/vex/VexExportMenu.vue";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { useAuthStore } from "@/stores/auth";
import { useStateStore } from "@/stores/state";
import { useUserStore } from "@/stores/user";

import ProjectSettingsDialog from "../list/components/ProjectSettingsDialog.vue";

// The updates load on demand, so the router's eager bundle stays small.
const UpdatesList = defineAsyncComponent(
  (() =>
    import("@/codeclarity_components/updates/sections/UpdatesList.vue")) as AsyncComponentLoader,
) as Component;

// One project: its name, its settings and its available updates.
const props = defineProps<{ projectId: string }>();

const state = useStateStore();
state.$reset();
state.page = "projects";

const userStore = useUserStore();
const auth = useAuthStore();
const repository = new ProjectRepository();

const orgId = computed(() => userStore.getDefaultOrg?.id);
const project = ref<Project | null>(null);
const error = ref(false);
const settingsOpen = ref(false);
// Project settings are for organization admins.
const canEditSettings = computed(() =>
  isOrgAdmin(userStore.getDefaultOrg?.role),
);

async function load(): Promise<void> {
  if (!orgId.value || !auth.getAuthenticated) return;
  error.value = false;
  try {
    const response = await repository.getProjectById({
      orgId: orgId.value,
      projectId: props.projectId,
      handleBusinessErrors: true,
    });
    project.value = response.data;
  } catch {
    error.value = true;
  }
}
watch([orgId, () => props.projectId], load, { immediate: true });
</script>

<template>
  <div class="flex flex-col gap-8 p-8">
    <RouterLink
      :to="{ name: 'projects' }"
      class="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" class="size-4" /> Projects
    </RouterLink>

    <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
      <AlertDescription>The project could not be loaded.</AlertDescription>
      <Button variant="outline" class="w-fit" @click="load">Try again</Button>
    </Alert>
    <div
      v-else-if="!project"
      role="status"
      aria-label="Loading the project"
      class="flex flex-col gap-3"
    >
      <Skeleton class="h-9 w-1/3" />
      <Skeleton class="h-20 w-full" />
    </div>
    <template v-else>
      <PageHeading :description="project.description || undefined">
        <span class="break-all">{{ project.name }}</span>
        <template #actions>
          <Button
            :as="RouterLink"
            :to="{
              name: 'analyses',
              params: { page: 'add' },
              query: { id: project.id },
            }"
            variant="outline"
            size="sm"
          >
            New analysis
          </Button>
          <VexExportMenu
            :project-id="project.id"
            :project-name="project.name"
          />
          <Button
            v-if="canEditSettings"
            variant="outline"
            size="sm"
            @click="settingsOpen = true"
          >
            <Settings2 aria-hidden="true" />
            Settings
          </Button>
        </template>
      </PageHeading>

      <section
        aria-labelledby="project-updates-heading"
        class="flex flex-col gap-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="project-updates-heading"
            class="text-xl font-bold tracking-tight text-foreground-strong"
          >
            Updates
          </h2>
          <RouterLink
            :to="{ name: 'updates', query: { project: project.id } }"
            class="text-sm font-medium text-foreground underline underline-offset-4 hover:no-underline"
            >Open in Updates</RouterLink
          >
        </div>
        <UpdatesList :project-id="project.id" />
      </section>

      <AiScansSection
        v-if="orgId"
        :org-id="orgId"
        :project-id="project.id"
        :hosted-allowed="project.allow_hosted_ai_scans !== false"
      />

      <ProjectSettingsDialog
        v-if="settingsOpen && orgId"
        :project="project"
        :org-id="orgId"
        :org-days="userStore.getDefaultOrg?.minimum_release_age_days"
        :open="settingsOpen"
        @update:open="(value: boolean) => (settingsOpen = value)"
        @changed="load"
      />
    </template>
  </div>
</template>
