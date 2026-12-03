<script setup lang="ts">
import { Input } from "@/shadcn/ui/input";
import { Label } from "@/shadcn/ui/label";
import { Textarea } from "@/shadcn/ui/textarea";

import { STATEMENT_MAX } from "../composables/useExceptionFields";

// The statement, issue link and expiry inputs of an exception form.
defineProps<{
  /** Prefix of the inputs' ids */
  id: string;
  /** An accepted risk must expire, so its expiry is not optional */
  expiryRequired: boolean;
  earliest: string;
  latest: string | undefined;
  statementPlaceholder?: string;
  /** The errors to show now; undefined hides one */
  statementError: string | undefined;
  linkError: string | undefined;
  expiryError: string | undefined;
}>();
const statement = defineModel<string>("statement", { required: true });
const link = defineModel<string>("link", { required: true });
const expires = defineModel<string>("expires", { required: true });
</script>

<template>
  <div class="flex flex-col gap-2">
    <Label :for="`${id}-statement`">Statement</Label>
    <Textarea
      :id="`${id}-statement`"
      v-model="statement"
      rows="3"
      :maxlength="STATEMENT_MAX"
      :placeholder="statementPlaceholder"
      :aria-invalid="statementError ? true : undefined"
      :aria-describedby="statementError ? `${id}-statement-error` : undefined"
    />
    <p
      v-if="statementError"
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
      :aria-invalid="linkError ? true : undefined"
      :aria-describedby="linkError ? `${id}-link-error` : undefined"
    />
    <p
      v-if="linkError"
      :id="`${id}-link-error`"
      class="text-sm text-destructive"
    >
      {{ linkError }}
    </p>
  </div>

  <div class="flex flex-col gap-2">
    <Label :for="`${id}-expires`">
      Expires on{{ expiryRequired ? "" : " (optional)" }}
    </Label>
    <Input
      :id="`${id}-expires`"
      v-model="expires"
      type="date"
      :min="earliest"
      :max="latest"
      :aria-invalid="expiryError ? true : undefined"
      :aria-describedby="expiryError ? `${id}-expires-error` : undefined"
    />
    <p
      v-if="expiryError"
      :id="`${id}-expires-error`"
      class="text-sm text-destructive"
    >
      {{ expiryError }}
    </p>
  </div>
</template>
