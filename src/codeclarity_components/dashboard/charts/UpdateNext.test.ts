import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import {
  type AvailableUpdate,
  ImpactLevel,
  ImpactReason,
  UpdateChange,
  UpdateEcosystem,
  UpdateRowKind,
  UpdateTargetKind,
  VersionJump,
} from "@/codeclarity_components/updates/updates.entity";

import { createTestApp, org } from "../../../../tests/real-app";

import UpdateNext from "./UpdateNext.vue";

const row = (
  pkg: string,
  target: string,
  extra: Partial<AvailableUpdate> = {},
): AvailableUpdate => ({
  key: `package:npm:${pkg}:same_major:${target}`,
  kind: UpdateRowKind.Package,
  update_group_id: null,
  update_group_name: null,
  target_kind: UpdateTargetKind.SameMajor,
  members: [
    {
      package: pkg,
      ecosystem: UpdateEcosystem.Npm,
      resolved_versions: ["4.17.15"],
      target_version: target,
      published_on: "2026-11-20T09:00:00.000Z",
      jump: VersionJump.Patch,
      changelog_url: null,
      new_dependencies: [],
    },
  ],
  eligible_on: "2026-11-22T09:00:00.000Z",
  too_new_note: null,
  hold: null,
  impact: ImpactLevel.Low,
  impact_reasons: [ImpactReason.PatchJump],
  resolved_vulnerability_count: 0,
  resolved_vulnerability_id: null,
  project_count: 1,
  projects: [
    {
      project_id: "p-1",
      project_name: "api",
      stale: false,
      workspaces: [
        {
          workspace: ".",
          package: pkg,
          resolved_version: "4.17.15",
          constraint: "^4.17.0",
          dev: false,
          change: UpdateChange.Lockfile,
          command: `npm update ${pkg}`,
          manifest_edit: null,
        },
      ],
    },
  ],
  is_new: false,
  done_count: 0,
  total_count: 1,
  ...extra,
});

const URL = `/org/${org.id}/updates`;

// The card on the dashboard, with the list the API answers.
async function mountUpdateNext(
  answer: { rows: AvailableUpdate[] } | null,
  status = 200,
) {
  const app = createTestApp({ signedIn: true });
  app.http.on(
    "GET",
    URL,
    answer ? { data: { ...answer, versions_as_of: null } } : {},
    status,
  );
  await app.visit("/");
  const wrapper = mount(UpdateNext, { global: app.global });
  return { app, wrapper };
}

describe("UpdateNext", () => {
  it("asks for the top five eligible updates", async () => {
    const { app } = await mountUpdateNext({ rows: [] });
    await flushPromises();

    const request = app.http.requests.find((r) => r.path === URL);
    expect(request?.query.get("tab")).toBe("eligible");
    expect(request?.query.get("limit")).toBe("5");
  });

  it("shows a loading state until the list arrives", async () => {
    const { wrapper } = await mountUpdateNext({ rows: [row("lodash", "1")] });

    expect(wrapper.find("[role='status']").attributes("aria-label")).toBe(
      "Loading Update next list",
    );
    await flushPromises();
    expect(wrapper.find("[role='status']").exists()).toBe(false);
  });

  it("lists each update with its versions, impact level and projects", async () => {
    const { wrapper } = await mountUpdateNext({
      rows: [
        row("lodash", "4.17.21", { is_new: true }),
        row("express", "5.1.0", {
          target_kind: UpdateTargetKind.Latest,
          impact: ImpactLevel.High,
          impact_reasons: [ImpactReason.MajorJump],
          project_count: 2,
          members: [
            {
              ...row("express", "5.1.0").members[0]!,
              resolved_versions: ["4.18.0", "4.19.2"],
              jump: VersionJump.Major,
            },
          ],
        }),
      ],
    });
    await flushPromises();

    const items = wrapper.findAll("[data-testid='update-next-entry']");
    expect(items.map((i) => i.find("h3").text())).toEqual([
      "lodash",
      "express",
    ]);
    expect(items[0]!.text()).toContain("4.17.15 to 4.17.21");
    expect(items[0]!.text()).toContain("Low impact");
    expect(items[0]!.text()).toContain("New");
    expect(items[0]!.text()).toContain("1 project");
    expect(items[1]!.text()).toContain("4.18.0, 4.19.2 to 5.1.0");
    expect(items[1]!.text()).toContain("High impact");
    expect(items[1]!.text()).toContain("2 projects");
    expect(items[1]!.text()).not.toContain("New");
  });

  it("links to the Updates page", async () => {
    const { wrapper } = await mountUpdateNext({ rows: [row("lodash", "1")] });
    await flushPromises();

    const link = wrapper.find("a[href='/updates']");
    expect(link.text()).toBe("All updates");
  });

  it("says when there is nothing to update", async () => {
    const { wrapper } = await mountUpdateNext({ rows: [] });
    await flushPromises();

    expect(wrapper.text()).toContain("Nothing to update");
  });

  it("says when the list could not be loaded and tries again", async () => {
    const { app, wrapper } = await mountUpdateNext(null, 500);
    await flushPromises();

    expect(wrapper.find("[role='alert']").text()).toContain(
      "The Update next list could not be loaded.",
    );
    app.http.on("GET", URL, {
      data: { rows: [row("lodash", "4.17.21")], versions_as_of: null },
    });
    await wrapper.find("[role='alert'] button").trigger("click");
    await flushPromises();
    expect(wrapper.findAll("[data-testid='update-next-entry']")).toHaveLength(
      1,
    );
  });
});
