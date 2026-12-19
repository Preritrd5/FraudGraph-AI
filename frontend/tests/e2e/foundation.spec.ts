import { expect, test } from "@playwright/test";
import path from "path";

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../../../docs/phase-03/screenshots"
);

const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 720 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

test.describe("Phase 3 Foundation Verification", () => {
  test("renders shell, switches themes, interacts with components, and has zero console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/", { waitUntil: "networkidle" });

    // Verify health probe connects to live FastAPI backend
    await expect(page.getByText("OK", { exact: true }).first()).toBeVisible({
      timeout: 20000,
    });

    // Capture desktop screenshot in initial theme, then toggle and capture second theme
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(250);
    const initialTheme = await page.locator("html").getAttribute("data-theme");
    expect(initialTheme === "obsidian" || initialTheme === "arctic").toBeTruthy();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `foundation-desktop-1440-${initialTheme}.png`),
      fullPage: true,
    });

    await page.getByTestId("theme-toggle").click();
    const toggledTheme = initialTheme === "obsidian" ? "arctic" : "obsidian";
    await expect(page.locator("html")).toHaveAttribute("data-theme", toggledTheme);
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `foundation-desktop-1440-${toggledTheme}.png`),
      fullPage: true,
    });

    // Ensure Obsidian is active for consistent remaining checks
    if (toggledTheme !== "obsidian") {
      await page.getByTestId("theme-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian");
    }

    // Keyboard & component interactions: Tabs, Dialog, Input validation
    await page.getByRole("tab", { name: /Risk Semantics/i }).click();
    await expect(page.getByText("Critical Alert")).toBeVisible();

    await page.getByRole("tab", { name: /Progress & Modals/i }).click();
    await page.getByRole("button", { name: /Open Modal Dialog/i }).click();
    await expect(page.getByText("Phase 3 Foundation Modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Phase 3 Foundation Modal")).not.toBeVisible();

    expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });

  test("enforces zero horizontal overflow across responsive viewports", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });
      expect(
        overflow.scrollWidth,
        `Horizontal overflow at ${vp.name}: scroll=${overflow.scrollWidth}, client=${overflow.clientWidth}`
      ).toBeLessThanOrEqual(overflow.clientWidth);

      if (vp.name === "mobile-390" || vp.name === "tablet-768") {
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `foundation-${vp.name}-obsidian.png`),
          fullPage: true,
        });
      }
    }
  });

  test("verifies dev-only 3D WebGL renderer, node selection, 2D Cytoscape fallback, and cleanup", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev-viz-test", { waitUntil: "networkidle" });
    if ((await page.locator("html").getAttribute("data-theme")) !== "obsidian") {
      await page.getByTestId("theme-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian");
    }
    await expect(page.getByTestId("fg3d-container")).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(800);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "dev-viz-3d-obsidian.png"),
      fullPage: true,
    });

    // Test node selection via accessible selector
    await page.getByLabel("Jump to account node").click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("selected-node-details")).toBeVisible();

    // Test WebGL unavailable fallback -> Cytoscape 2D
    await page.getByRole("button", { name: /Test WebGL Fallback/i }).click();
    await expect(page.getByTestId("webgl-fallback-banner")).toBeVisible();
    await expect(page.getByTestId("cy2d-container")).toBeVisible();
    await page.waitForTimeout(400);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "dev-viz-2d-fallback-obsidian.png"),
      fullPage: true,
    });

    // Navigate back to verify clean unmount without WebGL crashes
    await page
      .getByRole("navigation", { name: "Primary Navigation" })
      .getByRole("link", { name: /Command Foundation/i })
      .click();
    await expect(page.getByRole("heading", { name: /Command Center Foundation/i })).toBeVisible();

    expect(consoleErrors, `Unexpected viz console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });
});
