import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

// Runs after capture.shot.mts (one worker, files in name order).
test("composes the demo illustration", async ({ page }) => {
  await page.goto(new URL("./composition.html", import.meta.url).href);
  const images = page.locator("img");
  await expect(images).toHaveCount(4);
  for (const image of await images.all()) {
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  }
  await page.locator("#stage").screenshot({
    path: fileURLToPath(new URL("./out/demo_illu.png", import.meta.url)),
    omitBackground: true,
  });
});
