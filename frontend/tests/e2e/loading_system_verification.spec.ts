import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "../../..");
const EVIDENCE_DIR = path.join(ROOT, "docs", "design", "evidence", "loading-system");

function readRootEnv(): Record<string, string> {
  const envPath = path.join(ROOT, ".env");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  for (const raw of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

test.describe("Global Smooth Loading, Skeleton, Progress & Interaction System", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `load_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_Load_${tag}!9`;
  let userId: string | null = null;

  test.beforeAll(async () => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Loading System QA" },
    });
    if (error || !data.user) {
      throw new Error(`Failed creating loading QA user: ${error?.message}`);
    }
    userId = data.user.id;
  });

  test.afterAll(async () => {
    if (!userId) return;
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.auth.admin.deleteUser(userId);
  });

  test("verifies circular spinners, shimmers, skeletons, overlays, background refresh, error recovery & reduced motion", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
    });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Test Sign In button loading state + single-flight duplicate submission guard (Light -> Dark)
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");

    let authCalls = 0;
    await page.route("**/auth/v1/token*", async (route) => {
      authCalls += 1;
      await new Promise((r) => setTimeout(r, 1100));
      await route.continue();
    });

    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    const submitBtn = page.getByRole("button", { name: /^Sign In$/i });
    await submitBtn.click();
    await expect(page.getByRole("button", { name: /Signing in/i })).toBeDisabled();
    await expect(page.getByRole("button", { name: /Signing in/i }).locator("svg.fg-spinner")).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-button-spinner.png"), fullPage: false });

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 25_000 });
    expect(authCalls).toBe(1);
    await page.unroute("**/auth/v1/token*");

    // 2. Test Dashboard initial Skeletons (Dark theme & Light theme) + Background Refresh Indicator
    await expect(page.getByText(/IBM AML HI-Small/i).first()).toBeVisible({ timeout: 45_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });

    const installDelayedGate = async (urlPattern: string) => {
      let released = false;
      const resolvers: Array<() => void> = [];
      const handler = async (route: import("@playwright/test").Route) => {
        if (!released) {
          await new Promise<void>((resolve) => {
            resolvers.push(resolve);
            setTimeout(resolve, 6000);
          });
        }
        try {
          await route.continue();
        } catch {
          // Route may be torn down during test cleanup
        }
      };
      await page.route(urlPattern, handler);
      return async () => {
        released = true;
        resolvers.splice(0).forEach((fn) => fn());
        await page.unroute(urlPattern, handler);
      };
    };

    // Capture Dark Dashboard Skeletons via controlled gate on reload
    const releaseDark = await installDelayedGate("**/api/v1/analytics/**");
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".fg-skeleton-shimmer").first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-dashboard-skeletons.png"), fullPage: false });
    await releaseDark();
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 30_000 });

    // Capture Light Dashboard Skeletons + Reduced Motion check
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic", { timeout: 10_000 });
    await page.waitForTimeout(500);

    const releaseLight = await installDelayedGate("**/api/v1/analytics/**");
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".fg-skeleton-shimmer").first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-dashboard-skeletons.png"), fullPage: false });
    await releaseLight();
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 30_000 });

    // Capture Background Refresh Indicator while existing data remains visible
    const releaseRefresh = await installDelayedGate("**/api/v1/analytics/**");
    await page.getByRole("button", { name: /^Refresh$/i }).click();
    await expect(page.getByText(/Refreshing\.\.\./i).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible(); // Content preserved during background refresh!
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "background-refresh-indicator.png"), fullPage: false });
    await releaseRefresh();
    await page.waitForTimeout(500);

    // 3. Test Transaction Monitor Table Skeleton + Error Recovery + Retry
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });
    await page.waitForTimeout(500);

    const releaseTx = await installDelayedGate("**/api/v1/transactions*");
    await page.goto("/transactions", { waitUntil: "domcontentloaded" });
    await expect(page.locator("[aria-label='Loading tabular financial records']").first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-table-skeleton-transactions.png"), fullPage: false });
    await releaseTx();
    await expect(page.getByRole("button", { name: /^Inspect$/i }).first()).toBeVisible({ timeout: 25_000 });

    // Error recovery test (aborts filtered query cleanly & retry recovers)
    let failOnce = true;
    const compareHandler = async (route: import("@playwright/test").Route) => {
      if (failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "SIMULATED_UNAVAILABLE", message: "Simulated ML service timeout" } }),
        });
        return;
      }
      try {
        await route.continue();
      } catch {
        // Ignore teardown race
      }
    };
    await page.route("**/api/v1/ml/experiments/compare*", compareHandler);
    await page.goto("/evaluation", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Unable to load ML comparisons/i)).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "error-recovery.png"), fullPage: false });
    await page.getByRole("button", { name: /Retry Check/i }).click();
    await expect(page.getByText(/Comparative Model Evaluation Matrix/i).first()).toBeVisible({ timeout: 25_000 });
    await page.unroute("**/api/v1/ml/experiments/compare*", compareHandler);

    // 4. Test GraphLoader overlay preserving canvas & filters on /graph
    await page.goto("/graph", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Visible:\s*[1-9]\d*\s*nodes/i).first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(800);

    const releaseGraph = await installDelayedGate("**/api/v1/graph/explore*");
    await page.getByRole("button", { name: /2D Forensic/i }).click();
    await page.waitForTimeout(400);
    // Open filter panel & trigger non-blocking overlay update
    await page.getByRole("button", { name: /Filters/i }).click();
    await page.getByRole("button", { name: /^Apply Filters$/i }).click();
    await expect(page.getByText(/Updating network subgraph/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-graph-loading-overlay.png"), fullPage: false });
    await releaseGraph();
    await expect(page.getByText(/Updating network subgraph/i)).toHaveCount(0, { timeout: 15_000 });

    // 5. Reduced Motion check (disable shimmer animations dynamically) + Mobile 390px Skeleton check
    await page.emulateMedia({ reducedMotion: "reduce" });
    const releaseDataset = await installDelayedGate("**/api/v1/datasets*");
    await page.goto("/datasets", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".fg-skeleton-shimmer").first()).toBeVisible({ timeout: 20_000 });
    const shimmerAnimationName = await page.evaluate(() => {
      const el = document.querySelector(".fg-skeleton-shimmer");
      return el ? getComputedStyle(el).animationName : null;
    });
    expect(shimmerAnimationName).toBe("none");
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "reduced-motion-static-skeleton.png"), fullPage: false });
    await releaseDataset();

    await page.setViewportSize({ width: 390, height: 844 });
    const releaseMobile = await installDelayedGate("**/api/v1/analytics/**");
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".fg-skeleton-shimmer").first()).toBeVisible({ timeout: 20_000 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "mobile-loading-390.png"), fullPage: false });
    await releaseMobile();

    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
