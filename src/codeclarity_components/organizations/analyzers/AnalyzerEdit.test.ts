import { render, screen } from "@testing-library/vue";
import { describe, expect, it } from "vitest";

import { createTestApp, org } from "../../../../tests/real-app";

import AnalyzerEdit from "./AnalyzerEdit.vue";

// Opens the edit page by its URL for an analyzer the API answers with.
async function openEdit(global: boolean): Promise<void> {
  const app = createTestApp({ signedIn: true });
  app.http.on("GET", `/org/${org.id}/analyzers/a-1`, {
    data: {
      id: "a-1",
      name: "Default analyzer",
      global,
      description: "SBOM and vulnerabilities",
      created_on: "2025-01-10T10:00:00Z",
      steps: [[{ name: "js-sbom", version: "1.0.0", config: {} }]],
    },
  });
  app.http.on("GET", "/plugin", {
    data: [
      {
        name: "js-sbom",
        description: "Builds the SBOM",
        version: "1.0.0",
        depends_on: [],
        config: {},
      },
    ],
    entry_count: 1,
    page: 0,
    entries_per_page: 100,
    total_entries: 1,
    total_pages: 1,
    matching_count: 1,
    filter_count: {},
    status: "success",
  });
  await app.visit(`/orgs/edit/analyzers/${org.id}?analyzerId=a-1`);
  render(AnalyzerEdit, {
    props: { orgId: org.id },
    global: { ...app.global, stubs: { WorkflowDesigner: true } },
  });
}

describe("AnalyzerEdit", () => {
  it("shows no form for a global analyzer opened by URL", async () => {
    await openEdit(true);

    expect(
      await screen.findByText(
        "Default analyzer is shared by all organisations, so it cannot be edited.",
      ),
    ).toBeVisible();
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it("loads the organisation's own analyzer into the form", async () => {
    await openEdit(false);

    expect(await screen.findByDisplayValue("Default analyzer")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
});
