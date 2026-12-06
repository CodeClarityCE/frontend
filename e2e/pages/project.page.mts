import { type Locator, type Page } from "@playwright/test";

import { UpdatesPage } from "./updates.page.mjs";

/** A project's page, with the project and updates endpoints answered from fixtures. */
export class ProjectPage {
  readonly page: Page;
  readonly updates: UpdatesPage;
  readonly heading: Locator;
  readonly section: Locator;

  constructor(page: Page) {
    this.page = page;
    this.updates = new UpdatesPage(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.section = page.getByRole("region", { name: "Updates" });
  }

  async signIn(
    options: Parameters<UpdatesPage["signIn"]>[0] = {},
  ): Promise<void> {
    await this.updates.signIn(options);
    // AI scans are a preview the instance leaves off by default.
    await this.page.route("**/api/org/*/projects/*/ai_scans**", (route) =>
      route.fulfill({
        status: 403,
        json: {
          status_code: 403,
          status: "failure",
          error_code: "AiScansNotEnabled",
          error_message: "AI scans are not enabled on this instance.",
        },
      }),
    );
  }

  async goto(projectId: string): Promise<void> {
    await this.updates.shell.goto(`/project/${projectId}`);
  }
}
