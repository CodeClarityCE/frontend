import { expect, type Locator, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { DashboardPage, week } from "../pages/dashboard.page.mjs";

const out = (name: string): string =>
  fileURLToPath(new URL(`./out/${name}.png`, import.meta.url));
const style = readFileSync(
  new URL("../helpers/screenshot.css", import.meta.url),
  "utf8",
);

// A fuller trend than the test fixtures, so the chart reads as real use.
const trend = [
  week("2026-09-21", [6, 11, 18, 7, 1], 41, 0, 6, 58),
  week("2026-09-28", [5, 10, 16, 7, 1], 3, 7, 6, 62),
  week("2026-10-05", [5, 9, 15, 6, 1], 2, 5, 6, 64),
  week("2026-10-12", [4, 8, 13, 6, 0], 1, 6, 7, 68),
  week("2026-10-19", [3, 7, 12, 5, 0], 4, 6, 7, 71),
  week("2026-10-26", [2, 6, 11, 5, 0], 1, 4, 7, 75),
  week("2026-11-02", [2, 5, 9, 4, 0], 0, 5, 7, 80),
  week("2026-11-09", [1, 4, 8, 4, 0], 1, 3, 7, 83),
];

const licenses = { MIT: 412, ISC: 61, "Apache-2.0": 48, "BSD-3-Clause": 19 };

function fixNext(
  pkg: string,
  target: string,
  id: string,
  severity: string,
  projects: string[],
  extra: { kev?: boolean; vulns?: number } = {},
): Record<string, unknown> {
  return {
    kind: "UPGRADE_DIRECT",
    package: pkg,
    target_version: target,
    potentially_breaking: false,
    vulnerability_id: id,
    rank: {
      severity_class: severity,
      known_exploited: extra.kev ?? false,
      high_epss: extra.kev ?? false,
      prod: true,
      instance_count: projects.length,
    },
    vulnerability_count: extra.vulns ?? 1,
    project_count: projects.length,
    instance_count: projects.length,
    remediations: projects.map((name, i) => ({
      project_id: `p-${i}`,
      project_name: name,
      workspace: ".",
      command: null,
      ticket: null,
    })),
  };
}

const fixes = [
  fixNext(
    "lodash",
    "4.17.21",
    "CVE-2021-23337",
    "HIGH",
    ["web-frontend", "api-gateway"],
    {
      vulns: 2,
    },
  ),
  fixNext("axios", "1.8.2", "CVE-2025-27152", "HIGH", ["api-gateway"]),
  fixNext("cross-spawn", "7.0.5", "CVE-2024-21538", "HIGH", ["web-frontend"]),
];

// Real public npm advisories in place of the fixtures' placeholder ids.
function vuln(
  id: string,
  severity: string,
  score: number,
  projects: number,
  instances: number,
  epss: number | null,
): Record<string, unknown> {
  return {
    vulnerability_id: id,
    severity_class: severity,
    severity_score: score,
    project_count: projects,
    instance_count: instances,
    uncorroborated_count: 0,
    known_exploited: false,
    ticketed_instance_count: 0,
    overdue_instance_count: 0,
    epss,
  };
}

const vulnerabilities = [
  vuln("CVE-2021-44906", "CRITICAL", 9.8, 3, 4, 0.012),
  vuln("CVE-2019-10744", "CRITICAL", 9.1, 2, 2, 0.004),
  vuln("CVE-2024-21538", "HIGH", 7.5, 4, 6, 0.003),
  vuln("CVE-2021-23337", "HIGH", 7.2, 2, 3, 0.021),
];

async function answerVulnerabilities(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname.endsWith("/org/org-123/vulnerabilities"),
    (route) =>
      route.fulfill({
        json: {
          data: vulnerabilities,
          page: 0,
          entry_count: 4,
          entries_per_page: 50,
          total_entries: 20,
          total_pages: 1,
          matching_count: 20,
          filter_count: {},
          severity_counts: { CRITICAL: 2, HIGH: 5, MEDIUM: 9, LOW: 4, NONE: 0 },
          hidden_counts: { contradicted: 0, retired_all: 0, excepted: 0 },
        },
      }),
  );
}

async function shoot(
  target: Locator,
  name: string,
  width?: number,
): Promise<void> {
  // A full-width card is narrowed so it fits beside the window.
  if (width)
    await target.evaluate((el, w) => (el.style.width = `${w}px`), width);
  await target.scrollIntoViewIfNeeded();
  await target.screenshot({
    path: out(name),
    animations: "disabled",
    style,
  });
}

test("captures the Dashboard and its cards", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  const dashboard = new DashboardPage(page);
  await dashboard.signIn({ trend, licenseDist: licenses, fixNext: fixes });
  await answerVulnerabilities(page);
  await dashboard.goto();
  await expect(dashboard.heading).toHaveText("Dashboard");
  await expect(page.getByText("CVE-2021-44906")).toBeVisible();

  // The hero: the security overview, from the KPI tiles down.
  const tiles = page.getByText("Critical vulnerabilities", { exact: true });
  await tiles.scrollIntoViewIfNeeded();
  await tiles.evaluate((el) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - 82);
  });
  await page.screenshot({
    path: out("hero"),
    animations: "disabled",
    style,
  });

  const card = (heading: string): Locator =>
    page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByText(heading, { exact: true }) })
      .last();
  await shoot(card("Fix next"), "fix-next", 640);
  await shoot(card("Vulnerabilities summary"), "summary");
  await shoot(card("Open source licenses"), "licenses");
});
