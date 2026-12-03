import { type Ref, ref } from "vue";

import { useAuthStore } from "@/stores/auth";
import { useUserStore } from "@/stores/user";
import { APIErrors } from "@/utils/api/ApiErrors";
import { BusinessLogicError } from "@/utils/api/BaseRepository";
import { saveBlob } from "@/utils/download";
import { errorToast } from "@/utils/toasts";

import type { VexFormat } from "./vex";
import { VexRepository } from "./vex.repository";

/** Downloads a project's VEX document, of its current analysis unless one is named. */
export function useVexDownload(
  target: () => { projectId: string; projectName: string; analysisId?: string },
): { exporting: Ref<boolean>; download: (format: VexFormat) => Promise<void> } {
  const repository = new VexRepository();
  const userStore = useUserStore();
  const authStore = useAuthStore();
  const exporting = ref(false);

  async function download(format: VexFormat): Promise<void> {
    const org = userStore.getDefaultOrg;
    if (!org || !authStore.getAuthenticated || exporting.value) return;
    const { projectId, projectName, analysisId } = target();
    exporting.value = true;
    try {
      const blob = await repository.downloadVex({
        orgId: org.id,
        projectId,
        analysisId,
        format,
        handleBusinessErrors: true,
      });
      // The API's vex.controller.ts names the file by the same rule.
      const name = (projectName || projectId).replace(/[^A-Za-z0-9._-]/g, "_");
      saveBlob(blob, `${name}.${format}.json`);
    } catch (err) {
      errorToast(
        err instanceof BusinessLogicError &&
          err.error_code === APIErrors.VexAnalysisNotAvailable
          ? "No analysis with vulnerability results yet. Run one, then export the VEX."
          : "Could not export the VEX",
      );
    } finally {
      exporting.value = false;
    }
  }

  return { exporting, download };
}
