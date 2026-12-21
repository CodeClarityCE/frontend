<script setup lang="ts">
import type { SelectContentEmits, SelectContentProps } from "reka-ui";
import { type HTMLAttributes, onBeforeUnmount, watch } from "vue";
import { reactiveOmit } from "@vueuse/core";
import {
  injectSelectRootContext,
  SelectContent,
  SelectPortal,
  SelectViewport,
  useForwardPropsEmits,
} from "reka-ui";
import { cn } from "@/shadcn/lib/utils";
import { SelectScrollDownButton, SelectScrollUpButton } from ".";

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<SelectContentProps & { class?: HTMLAttributes["class"] }>(),
  {
    position: "popper",
  },
);
const emits = defineEmits<SelectContentEmits>();

const delegatedProps = reactiveOmit(props, "class");

const forwarded = useForwardPropsEmits(delegatedProps, emits);

// Reka hides the rest of the page with aria-hidden while the list is open but
// leaves it focusable; making it inert too keeps assistive tech and focus in step.
// Reka may hide the page after the list opens, so follow its marker as it changes.
const root = injectSelectRootContext();
const madeInert = new Set<Element>();
let observer: MutationObserver | undefined;

function followHidden(): void {
  for (const el of document.querySelectorAll("[data-aria-hidden]")) {
    if (!madeInert.has(el) && !el.hasAttribute("inert")) {
      el.setAttribute("inert", "");
      madeInert.add(el);
    }
  }
  for (const el of madeInert) {
    if (!el.hasAttribute("data-aria-hidden")) {
      el.removeAttribute("inert");
      madeInert.delete(el);
    }
  }
}

function releaseInert(): void {
  observer?.disconnect();
  observer = undefined;
  madeInert.forEach((el) => el.removeAttribute("inert"));
  madeInert.clear();
}

watch(root.open, (open) => {
  releaseInert();
  if (!open) return;
  followHidden();
  observer = new MutationObserver(followHidden);
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-aria-hidden"],
  });
});

onBeforeUnmount(releaseInert);
</script>

<template>
  <SelectPortal>
    <SelectContent
      data-slot="select-content"
      v-bind="{ ...$attrs, ...forwarded }"
      :class="
        cn(
          'relative z-50 max-h-96 min-w-32 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-raised data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
          position === 'popper' &&
            'data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1',
          props.class,
        )
      "
    >
      <SelectScrollUpButton />
      <SelectViewport
        :class="
          cn(
            'p-1',
            position === 'popper' &&
              'h-(--reka-select-trigger-height) w-full min-w-(--reka-select-trigger-width)',
          )
        "
      >
        <slot />
      </SelectViewport>
      <SelectScrollDownButton />
    </SelectContent>
  </SelectPortal>
</template>
