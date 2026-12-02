<script setup lang="ts">
import { Badge, type BadgeVariants } from "@/shadcn/ui/badge";

import { ImpactLevel, ImpactLevelLabels } from "../updates.entity";

// An impact level as a badge.
defineProps<{ level: ImpactLevel }>();

const LEVEL_VARIANTS: Record<ImpactLevel, BadgeVariants["variant"]> = {
  [ImpactLevel.High]: "destructive",
  [ImpactLevel.Review]: "default",
  [ImpactLevel.Low]: "secondary",
};
</script>

<template>
  <Badge :variant="LEVEL_VARIANTS[level]">{{ ImpactLevelLabels[level] }}</Badge>
</template>
