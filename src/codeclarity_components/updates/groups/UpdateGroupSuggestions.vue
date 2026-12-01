<script setup lang="ts">
import { Check, Pencil, X } from "@lucide/vue";
import { ref, watch } from "vue";

import { Badge } from "@/shadcn/ui/badge";
import { Button } from "@/shadcn/ui/button";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { errorToast, successToast } from "@/utils/toasts";

import {
  type UpdateGroupSuggestion,
  UpdateGroupSuggestionSourceLabels,
} from "../updates.entity";
import { UpdatesRepository } from "../updates.repository";

import UpdateGroupDialog from "./UpdateGroupDialog.vue";

// Suggested update groups for admins to accept, edit before accepting, or dismiss.
// `revision` changes whenever the organization's groups change.
const props = defineProps<{ orgId: string; revision: number }>();
const emit = defineEmits<{ changed: [] }>();

const repository = new UpdatesRepository();
const suggestions = ref<UpdateGroupSuggestion[]>([]);
const failed = ref(false);
const busy = ref(false);
const editing = ref<UpdateGroupSuggestion | null>(null);
const editorOpen = ref(false);

async function fetch(): Promise<void> {
  failed.value = false;
  try {
    suggestions.value = await repository.getGroupSuggestions({
      orgId: props.orgId,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
  } catch {
    failed.value = true;
  }
}
watch(() => props.revision, fetch, { immediate: true });

async function accept(suggestion: UpdateGroupSuggestion): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await repository.createGroup({
      orgId: props.orgId,
      data: { name: suggestion.name, patterns: suggestion.patterns },
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`Update group ${suggestion.name} saved`);
    emit("changed");
    await fetch();
  } catch (err) {
    // An overlap or a taken name is worth editing the suggestion for.
    errorToast(
      err instanceof BusinessLogicError
        ? err.error_message
        : "The update group could not be saved",
    );
  } finally {
    busy.value = false;
  }
}

function edit(suggestion: UpdateGroupSuggestion): void {
  editing.value = suggestion;
  editorOpen.value = true;
}

async function saved(): Promise<void> {
  emit("changed");
  await fetch();
}

async function dismiss(suggestion: UpdateGroupSuggestion): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await repository.dismissGroupSuggestion({
      orgId: props.orgId,
      key: suggestion.key,
      handleBusinessErrors: true,
      handleHTTPErrors: true,
    });
    successToast(`Suggestion ${suggestion.name} dismissed`);
    await fetch();
  } catch {
    errorToast("The suggestion could not be dismissed");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <p v-if="failed" class="text-sm text-muted-foreground">
    Suggested groups could not be loaded.
  </p>
  <section
    v-else-if="suggestions.length > 0"
    aria-labelledby="update-group-suggestions"
    class="flex flex-col gap-3"
  >
    <div class="flex flex-col gap-1">
      <h3 id="update-group-suggestions" class="font-medium">
        Suggested groups
      </h3>
      <p class="max-w-prose text-sm text-muted-foreground">
        Packages your projects declare that share an npm scope or a source
        repository. Nothing is grouped until you accept.
      </p>
    </div>
    <ul
      aria-label="Suggested groups"
      class="flex flex-col divide-y rounded-card border border-dashed"
    >
      <li
        v-for="suggestion in suggestions"
        :key="suggestion.key"
        class="flex flex-wrap items-center justify-between gap-3 p-3"
      >
        <div class="flex min-w-0 flex-col gap-1.5">
          <div class="flex flex-wrap items-baseline gap-2">
            <h4 class="font-medium break-all">{{ suggestion.name }}</h4>
            <span class="text-xs text-muted-foreground">{{
              UpdateGroupSuggestionSourceLabels[suggestion.source]
            }}</span>
          </div>
          <ul aria-label="Packages" class="flex flex-wrap gap-1.5">
            <li v-for="name in suggestion.packages" :key="name">
              <Badge variant="outline" class="font-mono">{{ name }}</Badge>
            </li>
          </ul>
        </div>
        <div class="flex shrink-0 flex-wrap gap-2">
          <Button
            size="sm"
            :disabled="busy"
            :aria-label="`Accept ${suggestion.name}`"
            @click="accept(suggestion)"
          >
            <Check aria-hidden="true" />
            Accept
          </Button>
          <Button
            variant="outline"
            size="sm"
            :aria-label="`Edit ${suggestion.name}`"
            @click="edit(suggestion)"
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            :disabled="busy"
            :aria-label="`Dismiss ${suggestion.name}`"
            @click="dismiss(suggestion)"
          >
            <X aria-hidden="true" />
            Dismiss
          </Button>
        </div>
      </li>
    </ul>
    <UpdateGroupDialog
      v-model:open="editorOpen"
      :org-id="orgId"
      :draft="editing"
      @saved="saved"
    />
  </section>
</template>
