<script setup lang="ts">
import { Pencil, Plus, Trash2 } from "@lucide/vue";
import { onMounted, ref } from "vue";

import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shadcn/ui/alert-dialog";
import { Badge } from "@/shadcn/ui/badge";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { errorToast, successToast } from "@/utils/toasts";

import type { UpdateGroup } from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

import UpdateGroupDialog from "./UpdateGroupDialog.vue";
import UpdateGroupSuggestions from "./UpdateGroupSuggestions.vue";

// The organization's update groups, for admins to create, edit and delete.
const props = defineProps<{ orgId: string }>();

const repository = new UpdatesRepository();
const groups = ref<UpdateGroup[]>([]);
const loading = ref(true);
const failed = ref(false);
const editing = ref<UpdateGroup | null>(null);
const editorOpen = ref(false);
const deleting = ref<UpdateGroup | null>(null);
const deleteOpen = ref(false);
const busy = ref(false);
// Bumped when groups change, so suggestions are read again.
const revision = ref(0);

async function fetch(): Promise<void> {
  failed.value = false;
  try {
    groups.value = await repository.getGroups({
      orgId: props.orgId,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(fetch);

async function changed(): Promise<void> {
  revision.value += 1;
  await fetch();
}

function edit(group: UpdateGroup | null): void {
  editing.value = group;
  editorOpen.value = true;
}

function askDelete(group: UpdateGroup): void {
  deleting.value = group;
  deleteOpen.value = true;
}

async function remove(): Promise<void> {
  const group = deleting.value;
  if (!group || busy.value) return;
  busy.value = true;
  try {
    await repository.deleteGroup({
      orgId: props.orgId,
      groupId: group.id,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`Update group ${group.name} deleted`);
    deleteOpen.value = false;
    await changed();
  } catch {
    errorToast("The update group could not be deleted");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <p class="max-w-prose text-sm text-muted-foreground">
        Packages updated together, such as eslint and its plugins, appear as one
        row on the Updates page and become eligible only once every member is.
      </p>
      <Button variant="outline" size="sm" @click="edit(null)">
        <Plus aria-hidden="true" />
        New group
      </Button>
    </div>
    <Skeleton v-if="loading" class="h-12 w-full" />
    <Alert v-else-if="failed" variant="destructive">
      <AlertDescription
        >The update groups could not be loaded.</AlertDescription
      >
    </Alert>
    <p v-else-if="groups.length === 0" class="text-sm text-muted-foreground">
      No update groups yet.
    </p>
    <ul
      v-else
      aria-label="Update groups"
      class="flex flex-col divide-y rounded-card border"
    >
      <li
        v-for="group in groups"
        :key="group.id"
        class="flex flex-wrap items-center justify-between gap-3 p-3"
      >
        <div class="flex min-w-0 flex-col gap-1.5">
          <h3 class="font-medium break-all">{{ group.name }}</h3>
          <ul aria-label="Patterns" class="flex flex-wrap gap-1.5">
            <li v-for="pattern in group.patterns" :key="pattern">
              <Badge variant="outline" class="font-mono">{{ pattern }}</Badge>
            </li>
          </ul>
        </div>
        <div class="flex shrink-0 gap-2">
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Edit ${group.name}`"
            @click="edit(group)"
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Delete ${group.name}`"
            @click="askDelete(group)"
          >
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        </div>
      </li>
    </ul>

    <UpdateGroupDialog
      v-model:open="editorOpen"
      :org-id="orgId"
      :group="editing"
      @saved="changed"
    />
    <UpdateGroupSuggestions
      :org-id="orgId"
      :revision="revision"
      @changed="fetch"
    />
    <AlertDialog v-model:open="deleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {{ deleting?.name }}?</AlertDialogTitle>
          <AlertDialogDescription>
            Its packages appear as rows of their own again, and the holds placed
            on the group are deleted with it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="destructive" :disabled="busy" @click="remove">
            Delete group
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
