<script lang="ts" setup>
import {
  type AsyncComponentLoader,
  type Component,
  computed,
  defineAsyncComponent,
  ref,
} from "vue";

import { BrandEmphasis, PageHeading } from "@/base_components/page";
import { leaveUnlessOrgAdmin } from "@/codeclarity_components/organizations/admin-only";
import {
  isOrgAdmin,
  type Organization,
} from "@/codeclarity_components/organizations/organization.entity";
import HeaderItem from "@/codeclarity_components/organizations/subcomponents/HeaderItem.vue";

const LicensePoliciesList = defineAsyncComponent(
  (() => import("./list/PoliciesList.vue")) as AsyncComponentLoader,
) as Component;
const LicensePolicyForm = defineAsyncComponent(
  (() => import("./license/LicensePolicyForm.vue")) as AsyncComponentLoader,
) as Component;

const props = defineProps<{
  page: string;
  orgId: string;
  action?: string;
}>();

// The list shows the license policies; add and edit open the form.
const showList = computed(() => props.action === "manage" || !props.action);
const isForm = computed(
  () => props.action === "add" || props.action === "edit",
);

// Only admins add or edit policies; others see the list without those actions.
const canManage = ref(false);

function checkRole(org: Organization): void {
  canManage.value = isOrgAdmin(org.role);
  if (isForm.value) leaveUnlessOrgAdmin(org);
}
</script>
<template>
  <div class="flex flex-col gap-8">
    <HeaderItem v-if="orgId" :org-id="orgId" @on-org-info="checkRole" />

    <template v-if="showList">
      <PageHeading
        description="License rules applied to the analyses of this organisation."
      >
        <BrandEmphasis>Policies</BrandEmphasis>
      </PageHeading>

      <LicensePoliciesList
        :page="page"
        :org-id="orgId"
        :can-manage="canManage"
      />
    </template>

    <LicensePolicyForm v-else-if="isForm" :org-id="orgId" :mode="action" />
  </div>
</template>
