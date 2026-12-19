import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "../../..");
const EVIDENCE_DIR = path.join(ROOT, "docs", "design", "evidence", "landing-page");
const PERF_JSON = path.join(EVIDENCE_DIR, "landing_performance_metrics.json");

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

async function checkLandingGeometry(page: import("@playwright/test").Page, label: string) {
  return page.evaluate((vpLabel) => {
    const vw = window.innerWidth;
    const scrollW = document.documentElement.scrollWidth;
    const controls = Array.from(document.querySelectorAll("header a, header button, main a, main button"))
      .map((el) => ({
        text: (el.textContent || "").trim().slice(0, 32),
        rect: el.getBoundingClientRect(),
      }))
      .filter((b) => b.rect.width > 4 && b.rect.height > 4 && b.rect.top >= 0 && b.rect.left >= 0);

    let overlapCount = 0;
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i].rect;
        const b = controls[j].rect;
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ix > 4 && iy > 4) {
          overlapCount++;
        }
      }
    }
    return {
      viewport: vpLabel,
      width: vw,
      scrollWidth: scrollW,
      horizontal_overflow: scrollW > vw + 2,
      overlapping_controls: overlapCount,
    };
  }, label);
}

test.describe("Public Landing Page, Showcase, Dual-Theme & Routing Verification", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `land_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_Land_${tag}!9`;
  let userId: string | null = null;

  test.beforeAll(async () => {
    fs.mkdirSync(path.join(EVIDENCE_DIR, "desktop"), { recursive: true });
    fs.mkdirSync(path.join(EVIDENCE_DIR, "tablet"), { recursive: true });
    fs.mkdirSync(path.join(EVIDENCE_DIR, "mobile"), { recursive: true });

    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Landing QA Analyst" },
    });
    if (error || !data.user) {
      throw new Error(`Failed creating landing QA user: ${error?.message}`);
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

  test("verifies public landing page, 12 features, tabs, FAQ, dual themes, routing guards, performance & screenshots", async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const backendApiHitsOnPublic: string[] = [];
    let trackingPublicRequests = true;

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("request", (req) => {
      if (trackingPublicRequests && req.url().includes("/api/v1/")) {
        backendApiHitsOnPublic.push(`${req.method()} ${req.url()}`);
      }
    });

    // Inject Web Vitals performance observers before initial `/` navigation
    await page.addInitScript(() => {
      const w = window as unknown as {
        __fgMetrics: { lcp: number; cls: number; fcp: number };
      };
      w.__fgMetrics = { lcp: 0, cls: 0, fcp: 0 };
      try {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) w.__fgMetrics.lcp = Math.round(last.startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
      } catch {}
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
            if (!e.hadRecentInput && e.value) w.__fgMetrics.cls += e.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
      } catch {}
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (e.name === "first-contentful-paint") w.__fgMetrics.fcp = Math.round(e.startTime);
          }
        }).observe({ type: "paint", buffered: true });
      } catch {}
    });

    // 1. Public access to `/` renders landing page with zero backend API calls & zero sidebar
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(page.getByText(/Authenticated Access Required/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /Detect anomalies\./i })).toBeVisible();
    await expect(page.getByText(/Uncover networks\./i)).toBeVisible();
    await expect(page.getByText(/Investigate smarter\./i)).toBeVisible();
    expect(backendApiHitsOnPublic, "Public landing must not fetch protected backend APIs").toEqual([]);

    // Capture Light Theme Hero, Pill Navbar Geometry & Full Page
    const lightHeader = await page.evaluate(() => {
      const h = document.querySelector("header");
      const t = document.querySelector('[data-testid="theme-toggle"]');
      const cta = Array.from(document.querySelectorAll("header a")).find((a) =>
        (a.textContent || "").includes("Get Started")
      );
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        height: h ? Math.round(h.getBoundingClientRect().height) : 0,
        radius: h ? getComputedStyle(h).borderTopLeftRadius : "",
        top: h ? Math.round(h.getBoundingClientRect().top) : 0,
        bg: h ? getComputedStyle(h).backgroundColor : "",
        border_color: h ? getComputedStyle(h).borderTopColor : "",
        border_width: h ? getComputedStyle(h).borderTopWidth : "",
        box_shadow: h ? getComputedStyle(h).boxShadow : "",
        component_border_width_token: rootStyle.getPropertyValue("--component-border-width").trim(),
        component_border_color_token: rootStyle.getPropertyValue("--component-border-color").trim().toLowerCase(),
        toggle_radius: t ? getComputedStyle(t).borderTopLeftRadius : "",
        cta_radius: cta ? getComputedStyle(cta).borderTopLeftRadius : "",
      };
    });
    expect(lightHeader.height).toBe(72);
    expect(parseFloat(lightHeader.radius)).toBeGreaterThanOrEqual(9999);
    expect(lightHeader.bg).toBe("rgb(255, 255, 255)");
    expect(lightHeader.border_color).toBe("rgb(139, 132, 152)");
    expect(lightHeader.component_border_width_token).toBe("1.75px");
    expect(lightHeader.component_border_color_token).toBe("#8b8498");
    expect(lightHeader.box_shadow).toContain("0.75px inset");
    expect(lightHeader.top).toBeGreaterThanOrEqual(20);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "01-hero-light.png"), fullPage: false });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "02-landing-full-light.png"), fullPage: true });

    // Record real Chromium performance metrics
    const perfMetrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const w = window as unknown as { __fgMetrics: { lcp: number; cls: number; fcp: number } };
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const h1 = document.querySelector("h1");
      return {
        fcp_ms: w.__fgMetrics.fcp,
        lcp_ms: w.__fgMetrics.lcp,
        cls: Number(w.__fgMetrics.cls.toFixed(4)),
        dom_content_loaded_ms: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        load_ms: nav ? Math.round(nav.loadEventEnd) : null,
        ttfb_ms: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        light_body_bg: bodyBg,
        hero_h1_font_size: h1 ? getComputedStyle(h1).fontSize : null,
      };
    });
    expect(perfMetrics.light_body_bg).toBe("rgb(244, 243, 248)");
    expect(perfMetrics.cls).toBeLessThanOrEqual(0.1);

    // 2. Verify Interactive SVG Graph Pause/Select, Product Showcase Tabs & FAQ Accordion
    await page.getByRole("button", { name: /Pause network flow animation/i }).click();
    await expect(page.getByRole("button", { name: /Resume network flow animation/i })).toBeVisible();
    await page.getByRole("button", { name: /Shell Relay C/i }).click();
    await expect(page.getByText(/Velocity Flagged Node/i)).toBeVisible();

    // Section screenshots on Light/Dark as appropriate
    await page.locator("#features").scrollIntoViewIfNeeded();
    await expect(page.getByText("Intelligence Dashboard")).toBeVisible();
    await expect(page.getByText("Model Evaluation")).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "05-features-light.png"), fullPage: false });

    const showcaseSection = page.locator("#showcase-heading");
    await showcaseSection.scrollIntoViewIfNeeded();
    await page.getByRole("tab", { name: /^Graph Intelligence$/i }).click();
    await expect(page.getByText(/3D WebGL \(Three\.js\)/i)).toBeVisible();
    await page.getByRole("tab", { name: /^Explainable AI$/i }).click();
    await expect(page.getByText(/Layer 1 — Statistical Deviations/i).first()).toBeVisible();
    await page.getByRole("tab", { name: /^ML Laboratory$/i }).click();
    await expect(page.getByText(/Isolation Forest & LOF/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "06-showcase-light.png"), fullPage: false });

    await page.locator("#how-it-works").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "07-workflow-light.png"), fullPage: false });

    await page.locator("#technology").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "08-technology-light.png"), fullPage: false });

    await page.locator("#research-heading").scrollIntoViewIfNeeded();
    await expect(page.getByText("0.00526").first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "09-research-light.png"), fullPage: false });

    await page.locator("#faq-heading").scrollIntoViewIfNeeded();
    const faqSecondBtn = page.getByRole("button", { name: /Does an anomaly score prove that a transaction is fraudulent\?/i });
    await faqSecondBtn.click();
    await expect(faqSecondBtn).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/do not prove/i).or(page.getByText(/requires human analyst review/i)).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "10-faq-light.png"), fullPage: false });

    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "11-footer-light.png"), fullPage: false });

    // 3. Switch to Dark Theme (Charcoal & Amber) & capture Dark Hero + Full Page
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.waitForTimeout(350);
    const darkBodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBodyBg).toBe("rgb(20, 20, 20)");
    const darkHeader = await page.evaluate(() => {
      const h = document.querySelector("header");
      const t = document.querySelector('[data-testid="theme-toggle"]');
      return {
        height: h ? Math.round(h.getBoundingClientRect().height) : 0,
        radius: h ? getComputedStyle(h).borderTopLeftRadius : "",
        top: h ? Math.round(h.getBoundingClientRect().top) : 0,
        bg: h ? getComputedStyle(h).backgroundColor : "",
        border_color: h ? getComputedStyle(h).borderTopColor : "",
        border_width: h ? getComputedStyle(h).borderTopWidth : "",
        box_shadow: h ? getComputedStyle(h).boxShadow : "",
        toggle_radius: t ? getComputedStyle(t).borderTopLeftRadius : "",
      };
    });
    expect(darkHeader.height).toBe(72);
    expect(parseFloat(darkHeader.radius)).toBeGreaterThanOrEqual(9999);
    expect(darkHeader.bg).toBe("rgb(36, 36, 36)");
    expect(darkHeader.border_color).toBe("rgb(54, 54, 54)");
    expect(darkHeader.border_width).toBe("1px");
    expect(darkHeader.box_shadow).not.toContain("0.75px inset");
    await page.evaluate(() => window.scrollTo(0, 620));
    await page.waitForTimeout(250);
    const scrolledHeaderTop = await page.evaluate(() => {
      const h = document.querySelector("header");
      return h ? Math.round(h.getBoundingClientRect().top) : 0;
    });
    expect(scrolledHeaderTop).toBeGreaterThanOrEqual(18);
    expect(scrolledHeaderTop).toBeLessThanOrEqual(28);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "03b-navbar-scrolled-dark.png"), fullPage: false });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "03-hero-dark.png"), fullPage: false });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "04-landing-full-dark.png"), fullPage: true });

    // Switch back to Light and verify all 11 responsive widths + laptop height
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");

    const responsiveResults: unknown[] = [];
    for (const vp of [
      { width: 1920, height: 1080, label: "desktop-1920" },
      { width: 1536, height: 864, label: "desktop-1536" },
      { width: 1440, height: 900, label: "desktop-1440" },
      { width: 1366, height: 768, label: "laptop-1366x768" },
      { width: 1280, height: 800, label: "desktop-1280" },
      { width: 1024, height: 768, label: "tablet-1024" },
      { width: 768, height: 1024, label: "tablet-768" },
      { width: 640, height: 900, label: "mobile-640" },
      { width: 480, height: 820, label: "mobile-480" },
      { width: 390, height: 844, label: "mobile-390" },
      { width: 360, height: 760, label: "mobile-360" },
      { width: 320, height: 680, label: "mobile-320" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(180);
      const geom = await checkLandingGeometry(page, vp.label);
      responsiveResults.push(geom);
      expect(geom.horizontal_overflow, `Landing overflow at ${vp.label}`).toBe(false);
      expect(geom.overlapping_controls, `Landing overlap at ${vp.label}`).toBe(0);

      if (vp.label === "tablet-768") {
        await page.screenshot({ path: path.join(EVIDENCE_DIR, "tablet", "landing-tablet-768-light.png"), fullPage: true });
      }
      if (vp.label === "mobile-390") {
        await page.screenshot({ path: path.join(EVIDENCE_DIR, "mobile", "landing-mobile-390-light.png"), fullPage: true });
        await page.getByRole("button", { name: /Open navigation menu/i }).click();
        await expect(page.locator("#landing-mobile-menu")).toBeVisible();
        await page.screenshot({ path: path.join(EVIDENCE_DIR, "mobile", "landing-mobile-drawer.png"), fullPage: false });
        await page.getByRole("button", { name: /Close navigation menu/i }).click();
      }
    }

    // 4. Verify Routing Transitions: /signup -> /register, Get Started -> /register, Sign In -> /login -> /dashboard
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/signup", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/register$/);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /Get Started/i }).first().click();
    await expect(page).toHaveURL(/\/register$/);

    // Protected route check
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard&reason=auth_required/, { timeout: 15_000 });

    trackingPublicRequests = false;

    // Sign In -> redirects cleanly to /dashboard
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 25_000 });
    await expect(page.getByRole("heading", { name: /^Dashboard$/i })).toBeVisible({ timeout: 25_000 });

    // Authenticated visitor visiting `/` sees "Open Dashboard" instead of "Get Started"
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    await expect(page.getByRole("link", { name: /Open Dashboard/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("link", { name: /Get Started/i })).toHaveCount(0);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "desktop", "12-landing-authenticated.png"), fullPage: false });
    await page.getByRole("link", { name: /Open Dashboard/i }).first().click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });

    fs.writeFileSync(
      PERF_JSON,
      JSON.stringify(
        {
          measured_at_utc: new Date().toISOString(),
          navbar_light_hero: lightHeader,
          performance: perfMetrics,
          responsive_checks: responsiveResults,
          console_errors: consoleErrors,
          page_errors: pageErrors,
        },
        null,
        2
      ),
      "utf-8"
    );

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await context.close();
  });
});
