<script lang="ts" setup>
import { ChevronDown, Download } from "@lucide/vue";

import { useVexDownload } from "@/codeclarity_components/vex/useVexDownload";
import { VEX_FORMATS } from "@/codeclarity_components/vex/vex";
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

import type { ExportFormat } from "./exports/sbomExportUtils";

// A menu of SBOM download formats, which the parent builds, and the analysis's VEX, which the API builds.
const props = defineProps<{
  exporting?: boolean;
  projectId: string;
  projectName: string;
  analysisId: string;
}>();

const vex = useVexDownload(() => ({
  projectId: props.projectId,
  projectName: props.projectName,
  analysisId: props.analysisId,
}));

const emit = defineEmits<{ export: [format: ExportFormat] }>();

const FORMATS: { id: ExportFormat; name: string; description: string }[] = [
  { id: "csv", name: "CSV", description: "Comma-separated values" },
  { id: "html", name: "HTML report", description: "A table you can print" },
  { id: "json", name: "JSON", description: "Every field, as JSON" },
  {
    id: "cyclonedx",
    name: "CycloneDX",
    description: "The industry standard SBOM format",
  },
];
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="outline" :disabled="exporting || vex.exporting.value">
        <Spinner v-if="exporting || vex.exporting.value" />
        <Download v-else aria-hidden="true" class="size-4" />
        {{ exporting || vex.exporting.value ? "Exporting" : "Export SBOM" }}
        <ChevronDown aria-hidden="true" class="size-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuLabel>Export format</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        v-for="format in FORMATS"
        :key="format.id"
        class="flex flex-col items-start gap-0.5"
        @select="emit('export', format.id)"
      >
        <span class="font-medium">{{ format.name }}</span>
        <span class="text-xs text-muted-foreground">{{
          format.description
        }}</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>VEX</DropdownMenuLabel>
      <DropdownMenuItem
        v-for="format in VEX_FORMATS"
        :key="format.id"
        class="flex flex-col items-start gap-0.5"
        @select="vex.download(format.id)"
      >
        <span class="font-medium">{{ format.name }}</span>
        <span class="text-xs text-muted-foreground">{{
          format.description
        }}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
