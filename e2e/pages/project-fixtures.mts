/** A project as GET /org/:org/projects/:project returns it, with readable defaults. */
export function projectDetail(
  id: string,
  name: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    added_on: "2026-10-01T09:00:00.000Z",
    default_branch: "main",
    url: `https://github.com/${name}`,
    name,
    description: "",
    type: "GITHUB",
    minimum_release_age_days: null,
    files: [],
    added_by: {
      id: "user-1",
      first_name: "John",
      last_name: "Doe",
      handle: "john",
      email: "john.doe@codeclarity.io",
      social: false,
      social_register_type: null,
      setup_done: true,
      activated: true,
      avatar_url: null,
      created_on: "2026-01-01T09:00:00.000Z",
      registration_verified: true,
      setup_temporary_conf: null,
    },
    ...overrides,
  };
}

/** The organization's project list, as GET /org/:org/projects returns it. */
export function projectList(
  projects: Record<string, unknown>[],
): Record<string, unknown> {
  return {
    status_code: 200,
    status: "success",
    data: projects.map((p) => ({ ...p, analyses: [] })),
    page: 0,
    entry_count: projects.length,
    entries_per_page: 100,
    total_entries: projects.length,
    total_pages: 1,
    matching_count: projects.length,
    filter_count: {},
  };
}

/** The projects of the sample updates. */
export const updateProjects = [
  projectDetail("proj-1", "api-gateway"),
  projectDetail("proj-2", "web-frontend"),
  projectDetail("proj-3", "shop"),
];
