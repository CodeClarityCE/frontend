<script setup lang="ts">
import type { AvailableUpdate } from "../updates.entity";

// One member's versions as "pkg 1.0.0, 1.1.0 to 2.0.0", with the target styled by `targetClass`.
withDefaults(
  defineProps<{
    member: AvailableUpdate["members"][number];
    withPackage?: boolean;
    targetClass?: string;
  }>(),
  { withPackage: true, targetClass: undefined },
);
</script>

<template>
  {{ withPackage ? `${member.package} ` : ""
  }}{{ member.resolved_versions.join(", ") }}
  to
  <span :class="targetClass">{{ member.target_version }}</span>
</template>
