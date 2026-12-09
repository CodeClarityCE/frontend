<script setup lang="ts">
import {
  ArrowLeft,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardCopy,
  TicketPlus,
  TriangleAlert,
} from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";

import {
  PageHeading,
  PreviewBadge,
  SeverityBadge,
  StatusBadge,
} from "@/base_components/page";
import { ticketRoute } from "@/codeclarity_components/tickets/ticket-route";
import {
  TicketStatusLabels,
  TicketStatusTones,
} from "@/codeclarity_components/tickets/tickets.entity";
import { Alert, AlertDescription } from "@/shadcn/ui/alert";
import { Button } from "@/shadcn/ui/button";
import { Skeleton } from "@/shadcn/ui/skeleton";
import { useAuthStore } from "@/stores/auth";
import { useStateStore } from "@/stores/state";
import { useUserStore } from "@/stores/user";
import { copyToClipboard } from "@/utils/clipboard";
import { successToast } from "@/utils/toasts";

import type { AiScanDetail, FindingDetail, FindingRow } from "./ai-scan.entity";
import { AiScansRepository } from "./ai-scans.repository";
import ExplanationText from "./components/ExplanationText.vue";
import FindingAdvice from "./components/FindingAdvice.vue";
import FindingEvidence from "./components/FindingEvidence.vue";
import FindingQuote from "./components/FindingQuote.vue";
import FindingReviewPanel from "./components/FindingReviewPanel.vue";
import {
  aiFindingSeverity,
  keyCitation,
  locationText,
  locationUrl,
  weaknessText,
} from "./finding-display";
import {
  flaggedQuotes,
  listedKeys,
  nextToReview,
  VERDICT_GROUPS,
  verdictKey,
  verdictReason,
} from "./finding-groups";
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
// The scan's other findings, for the links to them; the page works without.
const listed = ref<FindingRow[]>([]);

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
    const [loadedFinding, loadedScan, loadedList] = await Promise.all([
      repository.getFinding({ ...base, finding: props.findingKey }),
      repository.getScan(base),
      repository.listFindings(base).catch(() => []),
    ]);
    // Another finding starts at its top, as a new page would.
    if (finding.value && loadedFinding.key !== finding.value.key) {
      fullReason.value = false;
      window.scrollTo({ top: 0 });
    }
    listed.value = loadedList;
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

const next = computed(() =>
  finding.value ? nextToReview(listed.value, finding.value.key) : null,
);
const similar = computed(() =>
  finding.value
    ? listedKeys(
        finding.value.overlap.map((o) => o.key),
        listed.value,
        finding.value.key,
      )
    : [],
);
const keyQuote = computed(() =>
  finding.value ? keyCitation(finding.value) : null,
);
const otherQuotes = computed(
  () => finding.value?.citations.filter((c) => c !== keyQuote.value) ?? [],
);

const VERDICT_LOOKS = {
  confirmed: { icon: CircleCheck, tone: "text-success" },
  refuted: { icon: CircleX, tone: "text-neutral" },
  unverified: { icon: CircleHelp, tone: "text-warning" },
};
const verdict = computed(() => {
  const key = verdictKey(finding.value?.verdict);
  const title = VERDICT_GROUPS.find((g) => g.key === key)?.title;
  return { ...VERDICT_LOOKS[key], title };
});

function link(file: string, line: number | null): string | null {
  return locationUrl(linkBase.value, file, line);
}

// The finding as Markdown, for the clipboard and for a ticket.
function issueText(current: FindingDetail): string {
  const path = router.resolve({
    name: "aiScanFinding",
    params: {
      projectId: props.projectId,
      scanId: props.scanId,
      findingKey: current.key,
    },
  }).href;
  return findingIssueMarkdown(current, {
    findingUrl: new URL(path, window.location.origin).toString(),
    linkBase: linkBase.value,
    commit: scan.value?.source_commit ?? null,
  });
}

async function copyAsIssue(): Promise<void> {
  if (!finding.value) return;
  if (await copyToClipboard(issueText(finding.value)))
    successToast("Copied the finding as an issue");
}

const creatingTicket = ref(false);
const ticketProblem = ref<string | null>(null);

// Makes a ticket with the same text as Copy as issue; a second click finds the first ticket.
async function createTicket(): Promise<void> {
  const current = finding.value;
  if (!current || !orgId.value || creatingTicket.value) return;
  creatingTicket.value = true;
  ticketProblem.value = null;
  try {
    const made = await repository.createFindingTicket({
      orgId: orgId.value,
      projectId: props.projectId,
      scanId: props.scanId,
      finding: current.key,
      description: issueText(current),
      handleBusinessErrors: true,
    });
    successToast(made.created ? "Ticket created" : "This finding has a ticket");
    await load();
  } catch {
    ticketProblem.value = "The ticket could not be created.";
  } finally {
    creatingTicket.value = false;
  }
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
        <span class="flex flex-wrap items-center gap-2 wrap-anywhere">
          <span class="font-mono">{{ finding.key }}</span>
          {{ finding.summary ?? "(no summary)" }}
          <PreviewBadge />
        </span>
        <template #actions>
          <Button
            v-if="!finding.ticket"
            size="sm"
            :disabled="creatingTicket"
            @click="createTicket"
          >
            <TicketPlus aria-hidden="true" />
            Create ticket
          </Button>
          <Button variant="outline" size="sm" @click="copyAsIssue">
            <ClipboardCopy aria-hidden="true" />
            Copy as issue
          </Button>
        </template>
      </PageHeading>
      <p v-if="ticketProblem" role="alert" class="text-sm text-danger">
        {{ ticketProblem }}
      </p>
      <p
        v-if="finding.ticket"
        class="flex flex-wrap items-center gap-2 text-sm wrap-anywhere"
      >
        <span class="text-muted-foreground">Tracked by the ticket</span>
        <RouterLink
          :to="ticketRoute(finding.ticket.id)"
          class="font-medium underline underline-offset-4 hover:no-underline"
          >{{ finding.ticket.title }}</RouterLink
        >
        <StatusBadge
          :tone="TicketStatusTones[finding.ticket.status]"
          :label="TicketStatusLabels[finding.ticket.status]"
        />
      </p>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span class="inline-flex items-center gap-1.5">
          <span class="text-muted-foreground">Estimated severity</span>
          <SeverityBadge v-if="level" :level="level" />
          <span v-else>not given</span>
        </span>
        <span>Confidence {{ finding.confidence ?? "not given" }}</span>
        <span v-if="weaknessText(finding)">{{ weaknessText(finding) }}</span>
        <span v-if="finding.owasp">{{ finding.owasp }}</span>
        <span v-if="finding.is_new" class="font-semibold">New</span>
        <span v-if="finding.also.length > 0" class="text-muted-foreground">
          Also reported as {{ finding.also.join(", ") }}
        </span>
        <span v-if="similar.length > 0" class="text-muted-foreground">
          Looks similar to
          <template v-for="(key, index) in similar" :key="key"
            ><template v-if="index > 0">, </template
            ><RouterLink
              :to="{
                name: 'aiScanFinding',
                params: {
                  projectId: props.projectId,
                  scanId: props.scanId,
                  findingKey: key,
                },
              }"
              class="underline underline-offset-4 hover:no-underline"
              >{{ key }}</RouterLink
            ></template
          >
        </span>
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

      <!-- Verdict, review, evidence: in that order on a phone, with the review beside them on a computer. -->
      <div
        class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]"
      >
        <section
          aria-labelledby="finding-verifier-heading"
          class="flex flex-col gap-2 rounded-card border p-4 text-sm wrap-anywhere"
        >
          <h2
            id="finding-verifier-heading"
            class="flex items-center gap-2 text-lg font-semibold"
          >
            <component
              :is="verdict.icon"
              aria-hidden="true"
              class="size-5 shrink-0"
              :class="verdict.tone"
            />
            {{ verdict.title }}
          </h2>
          <p v-if="finding.verifier" class="max-w-prose">
            {{ verdictReason(finding.verifier.summary) }}
          </p>
          <p v-else class="max-w-prose">
            This finding has no verdict, so read it before you decide.
          </p>
          <p
            v-if="finding.citation_flags.length > 0"
            class="flex items-start gap-1 text-warning"
          >
            <TriangleAlert aria-hidden="true" class="mt-0.5 size-4 shrink-0" />
            {{ flaggedQuotes(finding.citation_flags.length) }}
          </p>
          <template v-if="finding.verifier?.reason">
            <ExplanationText
              v-if="fullReason"
              :text="finding.verifier.reason"
            />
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

        <FindingReviewPanel
          :key="finding.id"
          class="lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto"
          :org-id="orgId"
          :project-id="props.projectId"
          :scan-id="props.scanId"
          :finding="finding"
          :next="next"
          @reviewed="load"
        />

        <div class="flex min-w-0 flex-col gap-6">
          <FindingAdvice v-if="finding.advice" :advice="finding.advice" />
          <section
            v-if="keyQuote"
            aria-labelledby="finding-code-heading"
            class="flex flex-col gap-2"
          >
            <h2 id="finding-code-heading" class="text-lg font-semibold">
              Affected code
            </h2>
            <FindingQuote
              :key="finding.id"
              :citation="keyQuote"
              :link-base="linkBase"
              open
            />
          </section>
          <FindingEvidence
            :key="finding.id"
            :explanation="finding.explanation"
            :source-to-sink="finding.source_to_sink"
            :citations="otherQuotes"
            :link-base="linkBase"
            id-prefix="finding"
            fold-quotes
          />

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
      </div>
    </template>
  </div>
</template>
