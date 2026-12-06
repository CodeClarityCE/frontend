<script setup lang="ts">
import { ArrowLeft, ClipboardCopy, TriangleAlert } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";

import {
  PageHeading,
  PreviewBadge,
  SeverityBadge,
} from "@/base_components/page";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { useAuthStore } from "@/stores/auth";
import { useStateStore } from "@/stores/state";
import { useUserStore } from "@/stores/user";
import { copyToClipboard } from "@/utils/clipboard";
import { successToast } from "@/utils/toasts";

import type { AiScanDetail, FindingDetail } from "./ai-scan.entity";
import { AiScansRepository } from "./ai-scans.repository";
import FindingReviewPanel from "./components/FindingReviewPanel.vue";
import {
  aiFindingSeverity,
  locationText,
  locationUrl,
  overlapMarks,
  verifierLabel,
  weaknessText,
} from "./finding-display";
import { findingIssueMarkdown } from "./finding-issue";

// One AI scan finding: what it is, where, how it was found, and its review.
const props = defineProps<{
  projectId: string;
  scanId: string;
  findingKey: string;
}>();

const state = useStateStore();
state.$reset();
state.page = "projects";

const router = useRouter();
const userStore = useUserStore();
const auth = useAuthStore();
const repository = new AiScansRepository();

const orgId = computed(() => userStore.getDefaultOrg?.id);
const finding = ref<FindingDetail | null>(null);
const scan = ref<AiScanDetail | null>(null);
const error = ref(false);
const fullReason = ref(false);

async function load(): Promise<void> {
  if (!orgId.value || !auth.getAuthenticated) return;
  error.value = false;
  const base = {
    orgId: orgId.value,
    projectId: props.projectId,
    scanId: props.scanId,
    handleBusinessErrors: true,
  };
  try {
    const [loadedFinding, loadedScan] = await Promise.all([
      repository.getFinding({ ...base, finding: props.findingKey }),
      repository.getScan(base),
    ]);
    finding.value = loadedFinding;
    scan.value = loadedScan;
    // A merged member's key opens its root finding.
    if (loadedFinding.key !== props.findingKey) {
      await router.replace({
        name: "aiScanFinding",
        params: {
          ...router.currentRoute.value.params,
          findingKey: loadedFinding.key,
        },
      });
    }
  } catch {
    error.value = true;
  }
}
watch([orgId, () => props.findingKey], load, { immediate: true });

const linkBase = computed(() => scan.value?.link_base ?? null);
const level = computed(() =>
  finding.value ? aiFindingSeverity(finding.value.severity) : null,
);

function link(file: string, line: number | null): string | null {
  return locationUrl(linkBase.value, file, line);
}

async function copyAsIssue(): Promise<void> {
  if (!finding.value) return;
  const path = router.resolve({
    name: "aiScanFinding",
    params: {
      projectId: props.projectId,
      scanId: props.scanId,
      findingKey: finding.value.key,
    },
  }).href;
  const text = findingIssueMarkdown(finding.value, {
    findingUrl: new URL(path, window.location.origin).toString(),
    locationUrl: finding.value.file
      ? link(finding.value.file, finding.value.line)
      : null,
  });
  if (await copyToClipboard(text))
    successToast("Copied the finding as an issue");
}
</script>

<template>
  <div class="flex flex-col gap-6 p-8">
    <RouterLink
      :to="{
        name: 'aiScan',
        params: { projectId: props.projectId, scanId: props.scanId },
      }"
      class="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft aria-hidden="true" class="size-4" /> AI scan
    </RouterLink>

    <Alert v-if="error" variant="destructive" class="flex flex-col gap-3">
      <AlertDescription>The finding could not be loaded.</AlertDescription>
      <Button variant="outline" class="w-fit" @click="load">Try again</Button>
    </Alert>
    <div
      v-else-if="!finding || !orgId"
      role="status"
      aria-label="Loading the finding"
      class="flex flex-col gap-3"
    >
      <Skeleton class="h-9 w-1/3" />
      <Skeleton class="h-20 w-full" />
    </div>
    <template v-else>
      <PageHeading>
        <span class="flex flex-wrap items-center gap-2">
          <span class="font-mono">{{ finding.key }}</span>
          {{ finding.summary ?? "(no summary)" }}
          <PreviewBadge />
        </span>
        <template #actions>
          <Button variant="outline" size="sm" @click="copyAsIssue">
            <ClipboardCopy aria-hidden="true" />
            Copy as issue
          </Button>
        </template>
      </PageHeading>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span class="inline-flex items-center gap-1.5">
          <span class="text-muted-foreground">Estimated severity</span>
          <SeverityBadge v-if="level" :level="level" />
          <span v-else>not given</span>
        </span>
        <span>Confidence {{ finding.confidence ?? "not given" }}</span>
        <span>{{ verifierLabel(finding) }}</span>
        <span v-if="weaknessText(finding)">{{ weaknessText(finding) }}</span>
        <span v-if="finding.owasp">{{ finding.owasp }}</span>
        <span v-if="finding.is_new" class="font-semibold">New</span>
        <span v-if="finding.also.length > 0" class="text-muted-foreground">
          also {{ finding.also.join(", ") }}
        </span>
        <span
          v-if="finding.overlap.length > 0"
          class="font-mono text-muted-foreground"
          >{{ overlapMarks(finding).join(" ") }}</span
        >
      </div>
      <p v-if="finding.file" class="font-mono text-sm">
        <a
          v-if="link(finding.file, finding.line)"
          :href="link(finding.file, finding.line) ?? undefined"
          target="_blank"
          rel="noopener noreferrer"
          class="break-all underline underline-offset-4 hover:no-underline"
          >{{ locationText(finding.file, finding.line) }}</a
        >
        <span v-else class="break-all">{{
          locationText(finding.file, finding.line)
        }}</span>
      </p>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div class="flex min-w-0 flex-col gap-6">
          <p v-if="finding.explanation" class="text-sm leading-relaxed">
            {{ finding.explanation }}
          </p>

          <section
            v-if="finding.source_to_sink.length > 0"
            aria-labelledby="finding-steps-heading"
            class="flex flex-col gap-2"
          >
            <h2 id="finding-steps-heading" class="text-lg font-semibold">
              Source to sink
            </h2>
            <ol
              aria-label="Source to sink"
              class="flex list-decimal flex-col gap-1 pl-6 text-sm"
            >
              <li v-for="(step, index) in finding.source_to_sink" :key="index">
                <a
                  v-if="link(step.file, step.line)"
                  :href="link(step.file, step.line) ?? undefined"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="break-all font-mono underline underline-offset-4 hover:no-underline"
                  >{{ locationText(step.file, step.line) }}</a
                >
                <span v-else class="break-all font-mono">{{
                  locationText(step.file, step.line)
                }}</span>
                <span v-if="step.note">{{ " " + step.note }}</span>
              </li>
            </ol>
          </section>

          <section
            v-if="finding.citations.length > 0"
            aria-labelledby="finding-citations-heading"
            class="flex flex-col gap-3"
          >
            <h2 id="finding-citations-heading" class="text-lg font-semibold">
              Citations
            </h2>
            <figure
              v-for="(citation, index) in finding.citations"
              :key="index"
              class="flex flex-col gap-1"
            >
              <figcaption class="font-mono text-xs text-muted-foreground">
                {{ citation.file }}:{{ citation.start_line }}-{{
                  citation.end_line
                }}
              </figcaption>
              <p
                v-if="citation.flag"
                class="flex items-center gap-1 text-xs text-warning"
              >
                <TriangleAlert aria-hidden="true" class="size-3" />
                Citation {{ index + 1 }}: {{ citation.flag }}
              </p>
              <pre
                tabindex="0"
                class="overflow-x-auto rounded-control bg-muted p-3 text-xs"
              ><code><span
                v-for="(text, offset) in citation.lines"
                :key="offset"
                class="block"
              ><span class="mr-3 inline-block w-8 select-none text-right text-muted-foreground">{{ citation.start_line + offset }}</span>{{ text }}</span></code></pre>
            </figure>
          </section>

          <section
            v-if="finding.verifier"
            aria-labelledby="finding-verifier-heading"
            class="flex flex-col gap-2"
          >
            <h2 id="finding-verifier-heading" class="text-lg font-semibold">
              Verifier
            </h2>
            <p class="text-sm">{{ finding.verifier.summary }}</p>
            <template v-if="finding.verifier.reason">
              <p v-if="fullReason" class="text-sm text-muted-foreground">
                {{ finding.verifier.reason }}
              </p>
              <Button
                v-else
                variant="link"
                class="h-auto w-fit p-0"
                @click="fullReason = true"
              >
                Show the full reason
              </Button>
            </template>
          </section>

          <section
            aria-labelledby="finding-found-heading"
            class="flex flex-col gap-2"
          >
            <h2 id="finding-found-heading" class="text-lg font-semibold">
              How it was found
            </h2>
            <dl
              class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm"
            >
              <template v-if="finding.how_found.slice">
                <dt class="text-muted-foreground">Slice</dt>
                <dd>
                  <span class="font-mono">{{
                    finding.how_found.slice.key
                  }}</span>
                  {{ finding.how_found.slice.title }}
                </dd>
              </template>
              <template v-if="finding.how_found.hypothesis">
                <dt class="text-muted-foreground">Hypothesis</dt>
                <dd>
                  <span class="font-mono">{{
                    finding.how_found.hypothesis.key
                  }}</span>
                  {{ finding.how_found.hypothesis.summary ?? "(no summary)" }}
                  <span class="text-muted-foreground">
                    (attack focus {{ finding.how_found.hypothesis.focus }})
                  </span>
                </dd>
              </template>
              <template v-if="finding.how_found.pass !== null">
                <dt class="text-muted-foreground">Pass</dt>
                <dd>Pass {{ finding.how_found.pass }}</dd>
              </template>
              <template v-if="finding.how_found.verifier">
                <dt class="text-muted-foreground">Verifier probe</dt>
                <dd class="font-mono">{{ finding.how_found.verifier }}</dd>
              </template>
            </dl>
          </section>
        </div>

        <FindingReviewPanel
          :org-id="orgId"
          :project-id="props.projectId"
          :scan-id="props.scanId"
          :finding="finding"
          @reviewed="load"
        />
      </div>
    </template>
  </div>
</template>
