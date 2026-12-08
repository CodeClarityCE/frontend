<script setup lang="ts">
import { computed, useId } from "vue";

import { Button } from "@/shadcn/ui/button";
import { Label } from "@/shadcn/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shadcn/ui/native-select";
import { Textarea } from "@/shadcn/ui/textarea";

import type { HypothesisInput } from "../checkpoint-answer";

// A hypothesis typed by a person: slice from the list, attack focus from the catalog, a reason.
const props = defineProps<{
  legend: string;
  slices: { id: string; title: string }[];
  catalog: string[];
  // The submit button's label.
  submit: string;
}>();
const emit = defineEmits<{ submit: [] }>();
const model = defineModel<HypothesisInput>({ required: true });

const id = useId();
const complete = computed(
  () =>
    model.value.sliceId !== "" &&
    model.value.attackFocus !== "" &&
    model.value.reason.trim() !== "",
);
</script>

<template>
  <fieldset class="flex flex-col gap-2 rounded-card border p-3">
    <legend class="px-1 text-sm font-medium">{{ props.legend }}</legend>
    <div class="flex flex-wrap gap-3">
      <div class="flex flex-col gap-1">
        <Label :for="`${id}-slice`">Slice</Label>
        <NativeSelect
          :id="`${id}-slice`"
          v-model="model.sliceId"
          class="h-8 py-0 text-sm"
        >
          <NativeSelectOption
            v-for="s in props.slices"
            :key="s.id"
            :value="s.id"
          >
            {{ s.id }}: {{ s.title }}
          </NativeSelectOption>
        </NativeSelect>
      </div>
      <div class="flex flex-col gap-1">
        <Label :for="`${id}-focus`">Attack focus</Label>
        <NativeSelect
          :id="`${id}-focus`"
          v-model="model.attackFocus"
          class="h-8 py-0 text-sm"
        >
          <NativeSelectOption value="" disabled>Pick one</NativeSelectOption>
          <NativeSelectOption v-for="f in props.catalog" :key="f" :value="f">
            {{ f }}
          </NativeSelectOption>
        </NativeSelect>
      </div>
    </div>
    <div class="flex flex-col gap-1">
      <Label :for="`${id}-reason`">Reason</Label>
      <Textarea
        :id="`${id}-reason`"
        v-model="model.reason"
        rows="2"
        class="text-sm"
      />
    </div>
    <div>
      <Button
        variant="outline"
        size="sm"
        :disabled="!complete"
        @click="emit('submit')"
      >
        {{ props.submit }}
      </Button>
    </div>
  </fieldset>
</template>
