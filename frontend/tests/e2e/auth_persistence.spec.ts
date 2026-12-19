import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../../../docs/phase-04/screenshots"
);

function readRootEnv(): Record<string, string> {
  const envPath = path.resolve(__dirname, "../../../.env");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  for (const raw of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

test.describe("Phase 4 Auth UI & End-to-End Persistence", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const testEmail = `fg_e2e_${tag}@example.com`;
  const testPassword = `FG_E2E_${tag}!9`;
  let createdUserId: string | null = null;

  test.beforeAll(async () => {
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true,
      user_metadata: { display_name: "E2E Analyst" },
    });
    if (error || !data.user) {
      throw new Error(`Failed to provision E2E user: ${error?.message}`);
    }
    createdUserId = data.user.id;
  });

  test.afterAll(async () => {
    if (!createdUserId) return;
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.auth.admin.deleteUser(createdUserId);
  });

  test("redirects unauthenticated /settings, validates Auth screens, and captures screenshots", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("status of 400")) {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // Protected route redirect check
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings&reason=auth_required/);
    await expect(
      page.getByText(/Please sign in to access your protected investigator workspace/i)
    ).toBeVisible();

    // Ensure Obsidian theme & capture Login screenshot
    if ((await page.locator("html").getAttribute("data-theme")) !== "obsidian") {
      await page.getByTestId("auth-theme-toggle").click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian");
    }
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "auth-login-obsidian.png"),
      fullPage: true,
    });

    // Switch to Arctic & capture Login light screenshot
    await page.getByTestId("auth-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "auth-login-arctic.png"),
      fullPage: true,
    });

    // Test invalid credentials error state
    await page.getByLabel("Email Address").fill(testEmail);
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword!123");
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toBeVisible({ timeout: 15000 });

    // Visit /register and /forgot-password cleanly
    await page.goto("/register", { waitUntil: "networkidle" });
    if ((await page.locator("html").getAttribute("data-theme")) !== "obsidian") {
      await page.getByTestId("auth-theme-toggle").click();
    }
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "auth-register-obsidian.png"),
      fullPage: true,
    });

    await page.goto("/forgot-password", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("button", { name: /Send Recovery Link/i })
    ).toBeVisible();

    expect(consoleErrors, `Auth UI console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });

  test("verifies login, PostgreSQL persistence across reload & fresh browser session, and logout", async ({
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("status of 400")) {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email Address").fill(testEmail);
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20000 });
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByLabel("Display Name")).toHaveValue("E2E Analyst", {
      timeout: 15000,
    });

    // Update display name and preferences (persist to Supabase PostgreSQL)
    await page.getByLabel("Display Name").fill("E2E Verified Lead");
    await page.getByRole("button", { name: /Save Profile/i }).click();
    await expect(page.getByText("Profile Saved")).toBeVisible({ timeout: 15000 });

    await page.getByLabel(/Soft Grey & Violet \(Light\)/i).click();
    await page.getByRole("button", { name: /Save Preferences/i }).click();
    await expect(page.getByText("Preferences Persisted")).toBeVisible({
      timeout: 15000,
    });

    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "settings-protected-arctic.png"),
      fullPage: true,
    });

    // Reload same session and verify persisted values from PostgreSQL
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByLabel("Display Name")).toHaveValue("E2E Verified Lead", {
      timeout: 15000,
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");

    // Open a brand-new isolated browser context (fresh session, zero cookies/localStorage)
    const freshContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const freshPage = await freshContext.newPage();
    await freshPage.goto("/login", { waitUntil: "networkidle" });
    await freshPage.getByLabel("Email Address").fill(testEmail);
    await freshPage.getByLabel("Password", { exact: true }).fill(testPassword);
    await freshPage.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(freshPage).toHaveURL(/\/dashboard$/, { timeout: 20000 });
    await freshPage.goto("/settings", { waitUntil: "networkidle" });
    await expect(freshPage.getByLabel("Display Name")).toHaveValue("E2E Verified Lead", {
      timeout: 15000,
    });
    await expect(freshPage.locator("html")).toHaveAttribute("data-theme", "arctic");

    // Open Account Menu and Sign out, confirming /settings redirects back to /login
    await freshPage.getByTestId("sidebar-account-trigger").first().click();
    await freshPage.getByRole("menuitem", { name: /Sign Out/i }).click();
    await expect(freshPage).toHaveURL(/\/login/, { timeout: 15000 });
    await freshPage.goto("/settings", { waitUntil: "networkidle" });
    await expect(freshPage).toHaveURL(/\/login/);
    await freshContext.close();

    expect(consoleErrors, `Settings console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });
});
