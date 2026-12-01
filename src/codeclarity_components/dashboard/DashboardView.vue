<script setup lang="ts">
import { RefreshCw } from "@lucide/vue";

import { BrandEmphasis, PageHeading } from "@/base_components/page";
import { Button } from "@/shadcn/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shadcn/ui/card";
import { Skeleton } from "@/shadcn/ui/skeleton";

import FixNext from "./charts/FixNext.vue";
import MyWork from "./charts/MyWork.vue";
import UpdateNext from "./charts/UpdateNext.vue";
import { useDashboardData } from "./composables/useDashboardData";
import DashboardEmptyState from "./layout/DashboardEmptyState.vue";
import DashboardCharts from "./sections/DashboardCharts.vue";
import DashboardOverviewFilters from "./sections/DashboardOverviewFilters.vue";
import DashboardQuickStats from "./sections/DashboardQuickStats.vue";
import DashboardResearch from "./sections/DashboardResearch.vue";

const {
  activeIntegrationIds,
  hasData,
  hasIntegrations,
  hasProjects,
  hasAnalyses,
  hasError,
  isLoading,
  defaultOrg,
  refreshData,
  trend,
  vulnerabilityList,
  orgData,
} = useDashboardData();
</script>

<template>
  <div class="flex flex-col gap-10 p-8 pt-6">
    <PageHeading
      description="Your Experiments first, then the security of your projects."
    >
      <BrandEmphasis>Dashboard</BrandEmphasis>
    </PageHeading>

    <DashboardResearch />

    <section
      aria-labelledby="dashboard-projects-heading"
      class="flex flex-col gap-4"
    >
      <div class="flex items-center justify-between gap-4">
        <h2
          id="dashboard-projects-heading"
          class="text-xl font-bold tracking-tight text-foreground-strong"
        >
          Projects
        </h2>
        <Button
          v-if="hasData && !isLoading"
          variant="outline"
          size="sm"
          @click="() => void refreshData()"
        >
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div
        v-if="isLoading"
        role="status"
        aria-label="Loading the project overview"
        class="flex flex-col gap-6"
      >
        <Skeleton class="h-28 rounded-card" />
        <Skeleton class="h-80 rounded-card" />
      </div>
      <DashboardEmptyState
        v-else-if="hasError || !hasData"
        :is-error="hasError"
        :has-integrations="hasIntegrations"
        :has-projects="hasProjects"
        :has-analyses="hasAnalyses"
        :org-id="defaultOrg?.id"
        @retry="refreshData"
      />
      <template v-else>
        <Card class="rounded-card shadow-card">
          <CardHeader>
            <CardTitle class="text-base leading-normal">Fix next</CardTitle>
            <CardDescription>
              Remediations ranked by the worst severity they resolve, then known
              exploited or high EPSS, then prod over dev only, then how many
              instances they resolve
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FixNext />
          </CardContent>
        </Card>
        <Card class="rounded-card shadow-card">
          <CardHeader>
            <CardTitle class="text-base leading-normal">Update next</CardTitle>
            <CardDescription>
              The newest eligible updates of the dependencies your projects
              declare, with how closely to look before taking them
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UpdateNext />
          </CardContent>
        </Card>
        <Card class="rounded-card shadow-card">
          <CardHeader>
            <CardTitle class="text-base leading-normal">My work</CardTitle>
            <CardDescription>
              Open tickets assigned to you: overdue first, then due soon, then
              by Fix next rank
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MyWork />
          </CardContent>
        </Card>
        <DashboardOverviewFilters
          :trend="trend"
          :projects="orgData?.projects ?? []"
        />
        <DashboardQuickStats :trend="trend" />
        <DashboardCharts
          :integration-ids="activeIntegrationIds"
          :vulnerability-list="vulnerabilityList"
          :trend="trend"
          :projects="orgData?.projects ?? []"
          :org-id="defaultOrg?.id ?? ''"
        />
      </template>
    </section>
  </div>
</template>
