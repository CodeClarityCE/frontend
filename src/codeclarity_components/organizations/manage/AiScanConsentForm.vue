<script setup lang="ts">
import { ref, watch } from "vue";

import type { AiScanConsentText } from "@/codeclarity_components/ai_scans/ai-scan-endpoint.entity";
import { AiScanEndpointsRepository } from "@/codeclarity_components/ai_scans/ai-scan-endpoints.repository";
import { Checkbox } from "@/shadcn/ui/checkbox";
import { logger } from "@/utils/logger";

// The consent screen for a hosted endpoint: what leaves the instance, and the required checkbox.
// The model holds the consent to send once the checkbox is ticked, else null.
const props = defineProps<{ orgId: string; model: string; baseUrl: string }>();
const consent = defineModel<{
  authorized: boolean;
  text_version: number;
} | null>("consent", { required: true });

const repository = new AiScanEndpointsRepository();
const text = ref<AiScanConsentText | null>(null);
const failed = ref(false);
const ticked = ref(false);

async function load(): Promise<void> {
  text.value = null;
  failed.value = false;
  ticked.value = false;
  try {
    text.value = await repository.consentText({
      orgId: props.orgId,
      model: props.model,
      baseUrl: props.baseUrl,
      handleBusinessErrors: true,
    });
  } catch (err) {
    failed.value = true;
    logger.warn("Could not load the consent text", {
      component: "AiScanConsentForm",
      organizationId: props.orgId,
      stack: err instanceof Error ? err.stack : undefined,
    });
  }
}
watch(() => [props.orgId, props.model, props.baseUrl], load, {
  immediate: true,
});
watch([ticked, text], () => {
  consent.value =
    ticked.value && text.value
      ? { authorized: true, text_version: text.value.version }
      : null;
});
</script>

<template>
  <section
    aria-labelledby="ai-consent-heading"
    class="flex flex-col gap-3 rounded-md border px-4 py-3"
  >
    <h3 id="ai-consent-heading" class="font-medium text-foreground-strong">
      Consent to send source code to Anthropic
    </h3>
    <p v-if="failed" role="alert" class="text-sm text-destructive">
      The consent text could not be loaded. Close the dialog and try again.
    </p>
    <template v-else-if="text">
      <dl class="flex flex-col gap-2 text-sm">
        <div v-for="section in text.sections" :key="section.heading">
          <dt class="font-medium">{{ section.heading }}</dt>
          <dd class="text-muted-foreground">{{ section.body }}</dd>
        </div>
      </dl>
      <a
        :href="text.terms_url"
        target="_blank"
        rel="noopener noreferrer"
        class="text-sm underline underline-offset-4 hover:no-underline"
      >
        Anthropic's terms
      </a>
      <div class="flex items-start gap-2">
        <Checkbox
          id="ai-consent-authorized"
          v-model="ticked"
          aria-describedby="ai-consent-version"
        />
        <label for="ai-consent-authorized" class="text-sm font-medium">
          {{ text.checkbox }}
        </label>
      </div>
      <p id="ai-consent-version" class="text-xs text-muted-foreground">
        Consent text version {{ text.version }}, recorded with your name and the
        time.
      </p>
    </template>
    <p v-else class="text-sm text-muted-foreground">Loading the consent text</p>
  </section>
</template>
