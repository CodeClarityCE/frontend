<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";

import { Badge } from "@/shadcn/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/shadcn/ui/popover";
import { formatShortDate } from "@/utils/dateUtils";

import {
  type InstanceException,
  JUSTIFICATION_TEXT,
  KIND_TEXT,
} from "../exception.entity";

// An "Excepted" badge whose popover shows the exception's kind, justification, statement, author and expiry.
defineProps<{ exception: InstanceException }>();
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <button
        type="button"
        class="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label="Excepted, show the exception"
      >
        <Badge variant="secondary">Excepted</Badge>
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" class="w-80 text-sm">
      <dl class="flex flex-col gap-2" aria-label="Exception">
        <div>
          <dt class="font-medium">{{ KIND_TEXT[exception.kind] }}</dt>
          <dd v-if="exception.justification" class="text-muted-foreground">
            {{ JUSTIFICATION_TEXT[exception.justification] }}
          </dd>
        </div>
        <div>
          <dt class="sr-only">Statement</dt>
          <dd class="break-words">{{ exception.statement }}</dd>
        </div>
        <div class="text-xs text-muted-foreground">
          <dt class="sr-only">Recorded</dt>
          <dd>
            Recorded by {{ exception.created_by_name ?? "a deleted user" }} on
            {{ formatShortDate(exception.created_on) }}.
            {{
              exception.expires_on
                ? `Expires on ${formatShortDate(exception.expires_on)}.`
                : "Does not expire."
            }}
          </dd>
        </div>
        <div v-if="exception.external_url">
          <dt class="sr-only">Issue link</dt>
          <dd>
            <a
              :href="exception.external_url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-xs break-all underline"
            >
              {{ exception.external_url }}
              <ExternalLink aria-hidden="true" class="size-3" />
            </a>
          </dd>
        </div>
      </dl>
    </PopoverContent>
  </Popover>
</template>
