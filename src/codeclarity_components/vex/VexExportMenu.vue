<script lang="ts" setup>
import { ChevronDown, Download } from "@lucide/vue";

import { Button } from "@/shadcn/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shadcn/ui/dropdown-menu";
import { Spinner } from "@/shadcn/ui/spinner";

import { useVexDownload } from "./useVexDownload";
import { VEX_FORMATS } from "./vex";

// The project page's export menu: the VEX of the project's current analysis.
const props = defineProps<{ projectId: string; projectName: string }>();

const { exporting, download } = useVexDownload(() => ({
  projectId: props.projectId,
  projectName: props.projectName,
}));
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="outline" size="sm" :disabled="exporting">
        <Spinner v-if="exporting" />
        <Download v-else aria-hidden="true" class="size-4" />
        {{ exporting ? "Exporting" : "Export" }}
        <ChevronDown aria-hidden="true" class="size-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuLabel>VEX of the current analysis</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        v-for="format in VEX_FORMATS"
        :key="format.id"
        class="flex flex-col items-start gap-0.5"
        @select="download(format.id)"
      >
        <span class="font-medium">{{ format.name }}</span>
        <span class="text-xs text-muted-foreground">{{
          format.description
        }}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
