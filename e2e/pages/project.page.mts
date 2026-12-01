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

  signIn(options: Parameters<UpdatesPage["signIn"]>[0] = {}): Promise<void> {
    return this.updates.signIn(options);
  }

  async goto(projectId: string): Promise<void> {
    await this.updates.shell.goto(`/project/${projectId}`);
  }
}
