<script setup lang="ts">
import { Info } from "@lucide/vue";

// Not dismissible during the preview; the docs cover unmeasured JavaScript and hosted endpoints.
const DOCS_URL = "https://www.codeclarity.io/docs/features/ai-scans";
</script>

<template>
  <div
    role="note"
    aria-label="About AI scan findings"
    class="flex items-start gap-3 rounded-card border border-brand-subtle-border bg-brand-subtle p-4 text-sm text-brand-subtle-foreground"
  >
    <Info aria-hidden="true" class="mt-0.5 size-4 shrink-0" />
    <p>
      AI scan findings are suggestions from a language model and need your
      review. In our only test, it found 1 of 6 known vulnerabilities in one
      project.
      <a
        :href="DOCS_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="font-medium underline underline-offset-4 hover:no-underline"
        >How AI scans work</a
      >
    </p>
  </div>
</template>
