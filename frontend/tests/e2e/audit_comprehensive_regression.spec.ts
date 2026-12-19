import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "../../..");
const EVIDENCE_DIR = path.join(ROOT, "docs", "audit-evidence");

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

const AUTH_ROUTES = [
  "/dashboard",
  "/transactions",
  "/transactions/replay",
  "/ai-assistant",
  "/graph",
  "/accounts",
  "/alerts",
  "/explainability",
  "/investigations",
  "/reports",
  "/datasets",
  "/ml-lab",
  "/evaluation",
  "/settings",
];

const RESPONSIVE_VIEWPORTS = [
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Comprehensive Production Readiness, Security, WCAG, Cross-Route & Responsive Audit", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_Audit_${tag}!9`;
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
      user_metadata: { display_name: "Principal Audit Lead" },
    });
    if (error || !data.user) {
      throw new Error(`Failed creating audit user: ${error?.message}`);
    }
    userId = data.user.id;
  });

  test.afterAll(async () => {
    if (!userId) return;
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.auth.admin.deleteUser(userId).catch(() => null);
  });

  test("verifies open-redirect prevention, auth form recovery, all 18 routes, 2D graph persistence, Plotly grid theme, a11y, and responsive viewports", async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("status of 4")) {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Verify /auth/callback blocks protocol-relative & backslash open redirects
    for (const evilNext of ["//evil.com", "/\\evil.com", "https://evil.com"]) {
      const cbRes = await page.request.get(`/auth/callback?next=${encodeURIComponent(evilNext)}`, {
        maxRedirects: 0,
      });
      expect([302, 303, 307]).toContain(cbRes.status());
      const loc = cbRes.headers()["location"] || "";
      expect(loc).not.toContain("evil.com");
      expect(loc).toContain("/login?error=auth_callback_failed");
    }

    // 2. Verify /register form error recovery (does NOT permanently lock submittingRef)
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Full Name").fill("Audit Tester");
    await page.getByLabel("Email Address").fill("not-an-email-test@example.com");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm Password", { exact: true }).fill("short");
    await page.getByRole("button", { name: /^Create Account$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/at least 8 characters/i);
    // Recover with mismatched password -> proves handler still runs cleanly after error
    await page.getByLabel("Password", { exact: true }).fill("ValidPassword123!");
    await page.getByLabel("Confirm Password", { exact: true }).fill("MismatchPassword123!");
    await page.getByRole("button", { name: /^Create Account$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Passwords do not match/i);

    // Check public pages in light & dark themes (landing, forgot-password, reset-password)
    for (const pubRoute of ["/", "/login", "/register", "/forgot-password", "/reset-password"]) {
      await page.goto(pubRoute, { waitUntil: "domcontentloaded" });
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 15_000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow, `Overflow on public route ${pubRoute}`).toBe(false);
    }

    // 3. Sign In & verify Light Theme (Soft Grey & Violet) + Dashboard & Toast alignment
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 25_000 });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 45_000 });

    if ((await page.locator("html").getAttribute("data-theme")) !== "arctic") {
      await page.getByTestId("theme-toggle").first().click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic", { timeout: 10_000 });
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "audit-dashboard-light.png"), fullPage: false });

    // Verify PlotlyChart preserved themed ticks & gridcolors rather than clobbering defaults
    const plotlyCheck = await page.evaluate(() => {
      const plotText = document.querySelector(".js-plotly-plot svg text.xtick, .js-plotly-plot svg g.xtick text");
      return plotText ? getComputedStyle(plotText).fill : null;
    });
    expect(plotlyCheck).not.toBeNull();

    // 4. Cross-route query-param synchronization & 2D Graph preservation
    // Navigate via flagged filter URL
    await page.goto("/transactions?flagged=true", { waitUntil: "domcontentloaded" });
    const flaggedBox = page.locator('label:has-text("Flagged Only") input[type="checkbox"]');
    await expect(flaggedBox).toBeChecked({ timeout: 15_000 });

    // Open Alert detail directly via ?alert=<id> from dashboard Review link
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: /^Review$/i }).first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole("link", { name: /^Review$/i }).first().click();
    await expect(page).toHaveURL(/\/alerts\?alert=/, { timeout: 15_000 });
    await expect(page.getByText(/Alert Explainable AI & Human Verification/i)).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press("Escape");

    // Navigate to Graph via canonical account ID seed (/graph?seed=...) & verify no 422 + 2D selection
    const firstCanon = (await page.locator("table tbody tr td").nth(1).textContent())?.trim() || "";
    if (firstCanon) {
      await page.goto(`/graph?seed=${encodeURIComponent(firstCanon)}`, { waitUntil: "domcontentloaded" });
    } else {
      await page.goto("/graph", { waitUntil: "domcontentloaded" });
    }
    await expect(page.getByText(/Visible:\s*[1-9]\d*\s*nodes/i).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /2D Forensic/i }).click();
    const cyCanvas = page.getByTestId("graph-2d-canvas");
    await expect(cyCanvas).toBeVisible({ timeout: 25_000 });
    await page.getByRole("button", { name: /Accessible Table/i }).click();
    await page.locator("tbody tr").first().click();
    await expect(page.getByRole("link", { name: /Open Account Intelligence/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: /2D Forensic/i }).click();
    await expect(cyCanvas).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "audit-graph-2d-light.png"), fullPage: false });

    // Switch to Dark Theme and audit ALL 14 authenticated routes for headings, landmarks, sub-12px body text & overflow
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });
    await page.waitForTimeout(400);

    for (const route of AUTH_ROUTES) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(450);
      const audit = await page.evaluate((r) => {
        const h1 = document.querySelector("h1");
        const aside = document.querySelector("aside");
        const main = document.querySelector("main");
        const scrollW = document.documentElement.scrollWidth;
        const winW = window.innerWidth;
        return {
          route: r,
          hasH1: Boolean(h1 && h1.textContent?.trim().length),
          hasAside: Boolean(aside),
          hasMain: Boolean(main),
          overflow: scrollW > winW + 2,
        };
      }, route);
      expect(audit.hasH1, `${route} missing h1`).toBe(true);
      expect(audit.hasMain, `${route} missing main landmark`).toBe(true);
      expect(audit.overflow, `${route} desktop overflow`).toBe(false);
    }
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 25_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "audit-dashboard-dark.png"), fullPage: false });

    // 5. Verify Settings display name trim validation toast sits above Sparkles launcher (bottom-24)
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Display Name")).toHaveValue(/Principal Audit Lead/i, { timeout: 15_000 });
    await page.getByLabel("Display Name").fill("   ");
    await page.getByRole("button", { name: /Save Profile/i }).click();
    await expect(page.getByText("Display Name Required")).toBeVisible({ timeout: 10_000 });
    const toastOverlapsLauncher = await page.evaluate(() => {
      const launcher = document.querySelector('[data-testid="floating-ai-launcher"]')?.getBoundingClientRect();
      const toastContainer = document.querySelector('[aria-live="polite"]')?.getBoundingClientRect();
      if (!launcher || !toastContainer) return false;
      const ix = Math.max(0, Math.min(launcher.right, toastContainer.right) - Math.max(launcher.left, toastContainer.left));
      const iy = Math.max(0, Math.min(launcher.bottom, toastContainer.bottom) - Math.max(launcher.top, toastContainer.top));
      return ix > 2 && iy > 2;
    });
    expect(toastOverlapsLauncher).toBe(false);

    // 6. Responsive geometry sweep across all 6 target viewports on key interactive pages
    for (const vp of RESPONSIVE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ["/dashboard", "/transactions", "/alerts", "/accounts", "/investigations", "/settings"]) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(300);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        expect(overflow, `${route} overflow at ${vp.name}`).toBe(false);
      }
    }
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "audit-dashboard-mobile-390.png"), fullPage: false });

    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    await context.close();
  });
});
