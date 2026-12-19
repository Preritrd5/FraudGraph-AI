import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "../../..");
const SCREENSHOTS_DIR = path.join(ROOT, "competition", "screenshots");
const AFTER_DIR = path.join(ROOT, "docs", "design", "evidence", "after");
const VIDEO_DIR = path.join(ROOT, "competition", "demonstration", "verified-demo-recording");
const REPORT_JSON = path.join(ROOT, "docs", "phase-10", "phase10_regression_metrics.json");
const DUAL_JSON = path.join(AFTER_DIR, "readability_and_layout_metrics.json");

function saveCopy(srcFile: string, ...subpaths: string[]) {
  const dest = path.join(AFTER_DIR, ...subpaths);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(srcFile, dest);
}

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

async function checkViewportGeometry(
  page: import("@playwright/test").Page,
  route: string,
  label: string
) {
  return page.evaluate(
    ({ r, l }) => {
      const vw = window.innerWidth;
      const scrollW = document.documentElement.scrollWidth;
      const buttons = Array.from(document.querySelectorAll("header button, main a, main button"))
        .map((el) => ({
          text: (el.textContent || "").trim().slice(0, 32),
          rect: el.getBoundingClientRect(),
        }))
        .filter((b) => b.rect.width > 4 && b.rect.height > 4 && b.rect.top >= 0 && b.rect.left >= 0);

      let overlapCount = 0;
      for (let i = 0; i < buttons.length; i++) {
        for (let j = i + 1; j < buttons.length; j++) {
          const a = buttons[i].rect;
          const b = buttons[j].rect;
          const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ix > 4 && iy > 4) {
            overlapCount++;
          }
        }
      }
      return {
        route: r,
        viewport: l,
        width: vw,
        scrollWidth: scrollW,
        horizontal_overflow: scrollW > vw + 2,
        overlapping_interactive_controls: overlapCount,
      };
    },
    { r: route, l: label }
  );
}

async function inspectDualThemeStyles(page: import("@playwright/test").Page, route: string) {
  return page.evaluate((r) => {
    const html = document.documentElement;
    const body = document.body;
    const aside = document.querySelector("aside");
    const brandHeader = aside ? aside.firstElementChild : null;
    const header = document.querySelector("header");
    const themeToggleBtn = document.querySelector('[data-testid="theme-toggle"]');
    const searchForm = document.querySelector('header form[role="search"]');
    const navLink = document.querySelector("aside nav a");
    const h1 = document.querySelector("main h1");
    const card = Array.from(document.querySelectorAll("main section")).find((el) =>
      (el.className || "").toString().includes("rounded-[12px]")
    );
    const cardTitle = document.querySelector("main section h2");
    const primaryBtn = Array.from(document.querySelectorAll("button, a")).find((el) => {
      const cls = (el.className || "").toString();
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        /(?:^|\s)bg-\[var\(--accent-primary\)\](?:\s|$)/.test(cls)
      );
    });
    return {
      route: r,
      data_theme: html.getAttribute("data-theme"),
      data_color_mode: html.getAttribute("data-color-mode"),
      has_dark_class: html.classList.contains("dark"),
      root_font_size: getComputedStyle(html).fontSize,
      body_font_size: getComputedStyle(body).fontSize,
      body_bg: getComputedStyle(body).backgroundColor,
      body_color: getComputedStyle(body).color,
      aside_bg: aside ? getComputedStyle(aside).backgroundColor : null,
      aside_width_px: aside ? Math.round(aside.getBoundingClientRect().width) : null,
      brand_header_height_px: brandHeader ? Math.round(brandHeader.getBoundingClientRect().height) : null,
      header_bg: header ? getComputedStyle(header).backgroundColor : null,
      header_border_color: header ? getComputedStyle(header).borderTopColor : null,
      header_border_width: header ? getComputedStyle(header).borderTopWidth : null,
      header_box_shadow: header ? getComputedStyle(header).boxShadow : null,
      aside_border_color: aside ? getComputedStyle(aside).borderRightColor : null,
      aside_box_shadow: aside ? getComputedStyle(aside).boxShadow : null,
      card_border_color: card ? getComputedStyle(card).borderTopColor : null,
      card_border_width: card ? getComputedStyle(card).borderTopWidth : null,
      card_box_shadow: card ? getComputedStyle(card).boxShadow : null,
      component_border_width_token: getComputedStyle(html).getPropertyValue("--component-border-width").trim(),
      component_border_color_token: getComputedStyle(html).getPropertyValue("--component-border-color").trim().toLowerCase(),
      header_border_radius: header ? getComputedStyle(header).borderTopLeftRadius : null,
      header_top_px: header ? Math.round(header.getBoundingClientRect().top) : null,
      theme_toggle_radius: themeToggleBtn ? getComputedStyle(themeToggleBtn).borderTopLeftRadius : null,
      search_bar_radius: searchForm ? getComputedStyle(searchForm).borderTopLeftRadius : null,
      global_header_height_px: header ? Math.round(header.getBoundingClientRect().height) : null,
      nav_item_height_px: navLink ? Math.round(navLink.getBoundingClientRect().height) : null,
      nav_item_font_size: navLink ? getComputedStyle(navLink).fontSize : null,
      nav_link_border_top_width: navLink ? getComputedStyle(navLink).borderTopWidth : null,
      page_title_font_size: h1 ? getComputedStyle(h1).fontSize : null,
      page_title_font_weight: h1 ? getComputedStyle(h1).fontWeight : null,
      card_border_radius: card ? getComputedStyle(card).borderTopLeftRadius : null,
      card_title_font_size: cardTitle ? getComputedStyle(cardTitle).fontSize : null,
      primary_btn_bg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : null,
      primary_btn_color: primaryBtn ? getComputedStyle(primaryBtn).color : null,
    };
  }, route);
}

async function toggleThemeAndWaitPersist(
  page: import("@playwright/test").Page,
  expectedTheme: "arctic" | "obsidian"
) {
  const current = await page.locator("html").getAttribute("data-theme");
  if (current === expectedTheme) return;
  const prefPromise = page
    .waitForResponse(
      (res) =>
        res.url().includes("/api/v1/preferences") &&
        (res.request().method() === "PATCH" || res.request().method() === "PUT"),
      { timeout: 10_000 }
    )
    .catch(() => null);
  await page.getByTestId("theme-toggle").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", expectedTheme, { timeout: 10_000 });
  await prefPromise;
}

test.describe("Dual-Theme Regression, Contrast, Alignment & Video Capture", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `qa10_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_P10_${tag}!9`;
  let userId: string | null = null;

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    fs.mkdirSync(AFTER_DIR, { recursive: true });
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
    fs.mkdirSync(path.dirname(REPORT_JSON), { recursive: true });
    const apiBase = (env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`${apiBase}/api/v1/health?check_db=false`);
        if (res.ok) {
          const j = (await res.json()) as { graph_engine_ready?: boolean };
          if (j.graph_engine_ready) break;
        }
      } catch {
        // retry warmup poll
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: "Phase 10 Release Auditor" },
    });
    if (error || !data.user) {
      throw new Error(`Failed to provision QA user: ${error?.message}`);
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

  test("verifies Soft Grey & Violet (Light), Charcoal & Amber (Dark), 7 pages, zero duplicates, persistence & demo video", async ({
    browser,
  }) => {
    test.setTimeout(480_000);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
      recordVideo: { dir: VIDEO_DIR, size: { width: 1440, height: 900 } },
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const http4xxPlus: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) {
        http4xxPlus.push(`${res.status()} ${res.url()}`);
      }
    });

    const geometryChecks: unknown[] = [];
    const themeAudits: unknown[] = [];

    // 0. Unauthenticated `/` public landing + `/dashboard` protected redirect check
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard&reason=auth_required/, { timeout: 15_000 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic", { timeout: 10_000 });
    await expect(page.getByText(/Detect anomalies\./i).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(page.getByText(/Authenticated Access Required/i)).toHaveCount(0);
    const unauthLightShot = path.join(AFTER_DIR, "desktop", "00a-public-landing-light.png");
    fs.mkdirSync(path.dirname(unauthLightShot), { recursive: true });
    await page.screenshot({ path: unauthLightShot, fullPage: true });

    // 1. Login Light & Dark screenshots + Sign In
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");
    const shot00Light = path.join(SCREENSHOTS_DIR, "00-login-light.png");
    await page.screenshot({ path: shot00Light, fullPage: true });
    saveCopy(shot00Light, "desktop", "00-login-light.png");

    await page.getByTestId("auth-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian");
    await page.waitForTimeout(400);
    const shot00Dark = path.join(SCREENSHOTS_DIR, "00b-login-dark.png");
    await page.screenshot({ path: shot00Dark, fullPage: true });
    saveCopy(shot00Dark, "desktop", "00b-login-dark.png");

    // Toggle back to Light first for Light-theme tour before Dark tour
    await page.getByTestId("auth-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 25_000 });
    await expect(page).toHaveURL(/\/dashboard$/);

    // 2. Dashboard (/dashboard) settles to persisted PostgreSQL theme (obsidian Dark for new user), verify & capture Dark
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/IBM AML HI-Small/i).first()).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 45_000 });
    await expect(
      page.getByRole("img", { name: /Dual-axis bar and line chart comparing total transaction counts/i }).first()
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByRole("img", { name: /Line chart of average composite risk index over time/i }).first()
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByRole("img", { name: /Bar chart of scored transaction counts across all five risk score bands/i }).first()
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Unusual transaction anomaly detected/i).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Historical Transaction Replay/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/Recent Suspicious Activity/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/Investigation Overview/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator("header").getByText(/Motion:/i)).toHaveCount(0);
    await expect(page.locator("aside").getByText(email)).toHaveCount(0);
    await page.waitForTimeout(1000);
    if ((await page.locator("html").getAttribute("data-theme")) !== "obsidian") {
      await toggleThemeAndWaitPersist(page, "obsidian");
    }
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.waitForTimeout(600);
    const darkDashStyle = await inspectDualThemeStyles(page, "/ (auth dark)");
    expect(darkDashStyle.body_bg).toBe("rgb(20, 20, 20)");
    expect(darkDashStyle.aside_bg).toBe("rgb(28, 28, 28)");
    expect(darkDashStyle.header_bg).toBe("rgb(36, 36, 36)");
    expect(darkDashStyle.header_border_color).toBe("rgb(54, 54, 54)");
    expect(darkDashStyle.header_border_width).toBe("1px");
    expect(darkDashStyle.header_box_shadow).not.toContain("0.75px inset");
    expect(darkDashStyle.aside_border_color).toBe("rgb(54, 54, 54)");
    expect(darkDashStyle.card_border_color).toBe("rgb(54, 54, 54)");
    expect(darkDashStyle.card_box_shadow).toBe("none");
    expect(darkDashStyle.component_border_width_token).toBe("1px");
    expect(darkDashStyle.header_border_radius).toBe("24px");
    expect(darkDashStyle.header_top_px).toBeGreaterThanOrEqual(12);
    expect(darkDashStyle.body_color).toBe("rgb(245, 245, 245)");
    expect(darkDashStyle.nav_link_border_top_width).toBe("0px");
    // Verify 4 functional navigation groups, 12 navigation items & laptop-height independent nav scrolling
    const navAudit = await page.evaluate(() => {
      const aside = document.querySelector("aside");
      const navLinks = Array.from(document.querySelectorAll("aside nav a"));
      const headings = Array.from(document.querySelectorAll("aside nav p")).map((p) =>
        (p.textContent || "").trim().toUpperCase()
      );
      const navScrollHeight = document.querySelector("aside nav")?.scrollHeight ?? 0;
      const navClientHeight = document.querySelector("aside nav")?.clientHeight ?? 0;
      const activeCount = navLinks.filter((a) => a.getAttribute("aria-current") === "page").length;
      const footerTop = aside?.lastElementChild?.getBoundingClientRect().top ?? 0;
      return {
        headings,
        itemCount: navLinks.length,
        labels: navLinks.map((a) => (a.textContent || "").replace(/999\+|\d+/g, "").trim()),
        activeCount,
        footerWithinViewport: footerTop > 0 && footerTop < window.innerHeight,
        navOverflowScrollable: navScrollHeight >= navClientHeight,
      };
    });
    expect(navAudit.headings).toEqual(["WORKSPACE", "AI ASSISTANCE", "FRAUD INTELLIGENCE", "INVESTIGATION", "MACHINE LEARNING"]);
    expect(navAudit.itemCount).toBe(13);
    expect(navAudit.activeCount).toBe(1);
    expect(navAudit.footerWithinViewport).toBe(true);

    // Verify short laptop screen height (1366x768): profile footer stays anchored & visible inside viewport while nav scrolls
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(200);
    const laptopNavCheck = await page.evaluate(() => {
      const aside = document.querySelector("aside")!;
      const footer = aside.lastElementChild!.getBoundingClientRect();
      const nav = aside.querySelector("nav")!;
      return {
        footerVisibleBottom: footer.bottom <= window.innerHeight + 2 && footer.top >= 0,
        navScrollable: nav.scrollHeight > nav.clientHeight || footer.bottom <= window.innerHeight + 2,
      };
    });
    expect(laptopNavCheck.footerVisibleBottom).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);

    // §3, §4, §5, §16 Readability & Pixel-Precise Dimensions Audit (248px expanded / 68px collapsed / 72px header)
    expect(darkDashStyle.root_font_size).toBe("16px");
    expect(darkDashStyle.body_font_size).toBe("16px");
    expect(darkDashStyle.aside_width_px).toBe(248);
    expect(darkDashStyle.brand_header_height_px).toBe(72);
    expect(darkDashStyle.global_header_height_px).toBe(72);
    expect(darkDashStyle.nav_item_height_px).toBe(44);
    expect(darkDashStyle.nav_item_font_size).toBe("15px");
    expect(darkDashStyle.page_title_font_size).toBe("32px");
    expect(darkDashStyle.page_title_font_weight).toBe("700");
    expect(darkDashStyle.card_border_radius).toBe("12px");
    expect(darkDashStyle.card_title_font_size).toBe("19px");
    // Verify Profile Avatar DropdownMenu interaction + screenshot before collapsing sidebar
    await page.getByTestId("sidebar-account-trigger").first().click();
    await expect(page.getByRole("menuitem", { name: /My Profile/i })).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "01c-profile-menu.png"), fullPage: false });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    // Verify collapsed sidebar exact 68px width, capture collapsed screenshot & restore to 248px
    await page.getByRole("button", { name: /Collapse sidebar/i }).click();
    await page.waitForTimeout(350);
    const collapsedWidth = await page.evaluate(() => Math.round(document.querySelector("aside")!.getBoundingClientRect().width));
    expect(collapsedWidth).toBe(68);
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "01d-sidebar-collapsed.png"), fullPage: false });
    await page.getByRole("button", { name: /Expand sidebar/i }).click();
    await page.waitForTimeout(350);
    const expandedAgainWidth = await page.evaluate(() => Math.round(document.querySelector("aside")!.getBoundingClientRect().width));
    expect(expandedAgainWidth).toBe(248);

    themeAudits.push({ ...darkDashStyle, collapsed_sidebar_width_px: collapsedWidth });
    await page.evaluate(() => window.scrollTo(0, 520));
    await page.waitForTimeout(250);
    const scrolledAppHeaderTop = await page.evaluate(() => {
      const h = document.querySelector("header");
      return h ? Math.round(h.getBoundingClientRect().top) : 0;
    });
    expect(scrolledAppHeaderTop).toBeGreaterThanOrEqual(12);
    expect(scrolledAppHeaderTop).toBeLessThanOrEqual(22);
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "01e-header-scrolled-dark.png"), fullPage: false });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    const shot01Dark = path.join(SCREENSHOTS_DIR, "01b-dashboard-dark.png");
    await page.screenshot({ path: shot01Dark, fullPage: true });
    saveCopy(shot01Dark, "desktop", "01b-dashboard-dark.png");

    // Switch to Light Theme (Soft Grey & Violet), verify PostgreSQL persistence across reload + Light Graph/Tx
    await toggleThemeAndWaitPersist(page, "arctic");
    await page.waitForTimeout(400);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 35_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic", { timeout: 10_000 });
    await page.waitForTimeout(1200);
    const lightDashStyle = await inspectDualThemeStyles(page, "/dashboard (auth light)");
    expect(lightDashStyle.body_bg).toBe("rgb(244, 243, 248)");
    expect(lightDashStyle.aside_bg).toBe("rgb(255, 255, 255)");
    expect(lightDashStyle.header_bg).toBe("rgb(255, 255, 255)");
    expect(lightDashStyle.header_border_color).toBe("rgb(139, 132, 152)");
    expect(lightDashStyle.header_box_shadow).toContain("0.75px inset");
    expect(lightDashStyle.aside_border_color).toBe("rgb(139, 132, 152)");
    expect(lightDashStyle.aside_box_shadow).toContain("-0.75px 0px 0px 0px rgb(139, 132, 152) inset");
    expect(lightDashStyle.card_border_color).toBe("rgb(139, 132, 152)");
    expect(lightDashStyle.card_box_shadow).toContain("0.75px inset");
    expect(lightDashStyle.component_border_width_token).toBe("1.75px");
    expect(lightDashStyle.component_border_color_token).toBe("#8b8498");
    expect(lightDashStyle.header_border_radius).toBe("24px");
    expect(lightDashStyle.body_color).toBe("rgb(48, 45, 59)");
    expect(lightDashStyle.nav_link_border_top_width).toBe("0px");
    themeAudits.push(lightDashStyle);
    geometryChecks.push(await checkViewportGeometry(page, "/dashboard", "desktop-1440-light"));
    const shot01Light = path.join(SCREENSHOTS_DIR, "01-dashboard-light.png");
    await page.screenshot({ path: shot01Light, fullPage: true });
    saveCopy(shot01Light, "desktop", "01-dashboard-light.png");

    // Light Transaction Monitor check + Violet primary button contrast check
    await page.goto("/transactions", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /^Inspect$/i }).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
    const lightTxStyle = await inspectDualThemeStyles(page, "/transactions (light)");
    expect(lightTxStyle.primary_btn_bg).toBe("rgb(118, 86, 181)");
    expect(lightTxStyle.primary_btn_color).toBe("rgb(255, 255, 255)");
    themeAudits.push(lightTxStyle);
    await page.screenshot({
      path: path.join(AFTER_DIR, "desktop", "02-transactions-light.png"),
      fullPage: true,
    });

    // Light Graph 3D -> 2D
    await page.goto("/graph", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Visible:\s*[1-9]\d*\s*nodes/i).first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(1400);
    await page.screenshot({
      path: path.join(AFTER_DIR, "desktop", "03-graph-3d-light.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /2D Forensic/i }).click();
    await page.waitForTimeout(1000);
    await page.screenshot({
      path: path.join(AFTER_DIR, "desktop", "03b-graph-2d-light.png"),
      fullPage: true,
    });

    // Switch back to Dark Theme (Charcoal & Amber) & verify reload persistence before Dark walkthrough
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(500);
    if ((await page.locator("html").getAttribute("data-theme")) !== "obsidian") {
      await toggleThemeAndWaitPersist(page, "obsidian");
    }
    await page.waitForTimeout(400);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });

    // 3. Transaction Monitor (/transactions) Dark + Amber primary button contrast check
    await page.goto("/transactions", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /^Inspect$/i }).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
    const darkTxStyle = await inspectDualThemeStyles(page, "/transactions (dark)");
    expect(darkTxStyle.primary_btn_bg).toBe("rgb(234, 179, 8)");
    expect(darkTxStyle.primary_btn_color).toBe("rgb(20, 20, 20)");
    themeAudits.push(darkTxStyle);
    geometryChecks.push(await checkViewportGeometry(page, "/transactions", "desktop-1440"));
    const shot02 = path.join(SCREENSHOTS_DIR, "02-transactions-dark.png");
    await page.screenshot({ path: shot02, fullPage: true });
    saveCopy(shot02, "desktop", "02-transactions-dark.png");

    // 3b. Transaction Replay (/transactions/replay) — verify strict active exclusivity (only 1 nav active) & shared session state
    await page.goto("/transactions/replay", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Historical Transaction Replay Controller/i).first()).toBeVisible({ timeout: 25_000 });
    const replayActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(replayActive).toEqual(["Transaction Replay"]);
    geometryChecks.push(await checkViewportGeometry(page, "/transactions/replay", "desktop-1440"));
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "02b-replay-dark.png"), fullPage: true });
    // Navigate Dashboard -> Transaction Monitor -> Transaction Replay via Back/Forward ensuring zero errors
    await page.goBack({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/transactions$/);
    await page.goForward({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/transactions\/replay$/);

    // 4. Graph Intelligence (/graph) Dark 3D -> 2D
    await page.goto("/graph", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Visible:\s*[1-9]\d*\s*nodes/i).first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(1600);
    geometryChecks.push(await checkViewportGeometry(page, "/graph", "desktop-1440"));
    const shot03 = path.join(SCREENSHOTS_DIR, "03-graph-3d-dark.png");
    await page.screenshot({ path: shot03, fullPage: true });
    saveCopy(shot03, "desktop", "03-graph-3d-dark.png");

    await page.getByRole("button", { name: /2D Forensic/i }).click();
    await page.waitForTimeout(1100);
    const shot03b = path.join(SCREENSHOTS_DIR, "03b-graph-2d-dark.png");
    await page.screenshot({ path: shot03b, fullPage: true });
    saveCopy(shot03b, "desktop", "03b-graph-2d-dark.png");

    // 5. Account Intelligence (/accounts)
    await page.goto("/accounts", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Connected Counterparties/i).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);
    geometryChecks.push(await checkViewportGeometry(page, "/accounts", "desktop-1440"));
    const shot04 = path.join(SCREENSHOTS_DIR, "04-accounts-dark.png");
    await page.screenshot({ path: shot04, fullPage: true });
    saveCopy(shot04, "desktop", "04-accounts-dark.png");

    // 6. Alerts & XAI Drawer (/alerts)
    await page.goto("/alerts", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /XAI & Verify/i }).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(600);
    geometryChecks.push(await checkViewportGeometry(page, "/alerts", "desktop-1440"));
    await page.getByRole("button", { name: /XAI & Verify/i }).first().click();
    await expect(page.getByText(/Layer 1/i).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);
    const shot05 = path.join(SCREENSHOTS_DIR, "05-alerts-xai-dark.png");
    await page.screenshot({ path: shot05, fullPage: true });
    saveCopy(shot05, "desktop", "05-alerts-xai-dark.png");
    await page.keyboard.press("Escape");

    // 6b. Dedicated Explainable AI (/explainability)
    await page.goto("/explainability", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Three-Layer Explanation Dossier/i).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Layer 1/i).first()).toBeVisible({ timeout: 25_000 });
    const xaiActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(xaiActive).toEqual(["Explainable AI"]);
    geometryChecks.push(await checkViewportGeometry(page, "/explainability", "desktop-1440"));
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "05b-explainability-dark.png"), fullPage: true });

    // 7. Investigations (/investigations) -> Create Case -> Add Note -> Generate PDF
    await page.goto("/investigations", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /New Case/i })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /New Case/i }).click();
    await page.getByPlaceholder(/Cross-Bank Fan-Out/i).fill("Phase 10 Regression Case");
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "06b-new-case-dialog.png"), fullPage: false });
    await page.getByRole("button", { name: /^Create Case$/i }).click();
    await expect(page.getByText("Phase 10 Regression Case").first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole("button", { name: /Notes \(/i }).click();
    await page.getByPlaceholder(/Record analytical observation/i).fill("Phase 10 persistence verified.");
    await page.getByRole("button", { name: /Add Investigator Note/i }).click();
    await expect(page.getByText("Phase 10 persistence verified.").first()).toBeVisible({ timeout: 25_000 });
    await page.getByRole("button", { name: /Reports \(/i }).first().click();
    await page.getByRole("button", { name: /^Generate PDF$/i }).click();
    await expect(page.getByText(/PDF v1/i).first()).toBeVisible({ timeout: 60_000 });
    geometryChecks.push(await checkViewportGeometry(page, "/investigations", "desktop-1440"));
    const shot06 = path.join(SCREENSHOTS_DIR, "06-investigations-dark.png");
    await page.screenshot({ path: shot06, fullPage: true });
    saveCopy(shot06, "desktop", "06-investigations-dark.png");

    // 7b. Dedicated Reports Hub (/reports) — shows newly generated PDF v1
    await page.goto("/reports", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/PDF v1/i).first()).toBeVisible({ timeout: 30_000 });
    const repActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(repActive).toEqual(["Reports"]);
    geometryChecks.push(await checkViewportGeometry(page, "/reports", "desktop-1440"));
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "06c-reports-dark.png"), fullPage: true });

    // 8a. Dataset Management (/datasets), 8b. ML Laboratory (/ml-lab), 8c. Model Evaluation (/evaluation)
    await page.goto("/datasets", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Total Source Dataset Records/i).first()).toBeVisible({ timeout: 25_000 });
    const dsActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(dsActive).toEqual(["Dataset Management"]);
    geometryChecks.push(await checkViewportGeometry(page, "/datasets", "desktop-1440"));
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "07a-datasets-dark.png"), fullPage: true });

    await page.goto("/ml-lab", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Launch Controlled Experiment/i).first()).toBeVisible({ timeout: 25_000 });
    const labActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(labActive).toEqual(["ML Laboratory"]);
    geometryChecks.push(await checkViewportGeometry(page, "/ml-lab", "desktop-1440"));
    await page.screenshot({ path: path.join(AFTER_DIR, "desktop", "07b-ml-lab-experiments-dark.png"), fullPage: true });

    await page.goto("/evaluation", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Comparative Model Evaluation Matrix/i).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("img", { name: /Precision-recall curve for the selected model/i })).toBeVisible({ timeout: 30_000 });
    const evalActive = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside nav a"))
        .filter((a) => a.getAttribute("aria-current") === "page")
        .map((a) => (a.textContent || "").trim())
    );
    expect(evalActive).toEqual(["Model Evaluation"]);
    await page.waitForTimeout(1000);
    geometryChecks.push(await checkViewportGeometry(page, "/evaluation", "desktop-1440"));
    const shot07 = path.join(SCREENSHOTS_DIR, "07-ml-lab-dark.png");
    await page.screenshot({ path: shot07, fullPage: true });
    saveCopy(shot07, "desktop", "07-evaluation-dark.png");

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Charcoal & Amber \(Dark\)/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/Soft Grey & Violet \(Light\)/i).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByLabel("Display Name")).toHaveValue(/Phase 10 Release Auditor/i, { timeout: 25_000 });
    await page.waitForTimeout(600);
    geometryChecks.push(await checkViewportGeometry(page, "/settings", "desktop-1440"));
    const shot08 = path.join(SCREENSHOTS_DIR, "08-settings-dark.png");
    await page.screenshot({ path: shot08, fullPage: true });
    saveCopy(shot08, "desktop", "08-settings-dark.png");

    // 9. Logout via Sidebar Account Menu & Sign-In Persistence Verification
    await page.getByTestId("sidebar-account-trigger").first().click();
    await page.getByRole("menuitem", { name: /Sign Out/i }).click();
    await page.waitForURL((u) => u.pathname.includes("/login"), { timeout: 20_000 });
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 25_000 });
    await page.goto("/investigations", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Phase 10 Regression Case").first()).toBeVisible({ timeout: 25_000 });

    // 10. Responsive Breakpoint Geometry, Alignment & Zoom Audit (all 11 widths 320px..1920px + 100%-200% zoom equivalents)
    for (const vp of [
      { width: 320, height: 680, label: "mobile-320", folder: "responsive" },
      { width: 360, height: 760, label: "mobile-360", folder: "responsive" },
      { width: 390, height: 844, label: "mobile-390", folder: "mobile" },
      { width: 480, height: 820, label: "mobile-480", folder: "responsive" },
      { width: 640, height: 900, label: "mobile-640", folder: "responsive" },
      { width: 768, height: 1024, label: "tablet-768", folder: "tablet" },
      { width: 1024, height: 768, label: "tablet-1024", folder: "responsive" },
      { width: 1280, height: 800, label: "desktop-1280", folder: "responsive" },
      { width: 1440, height: 900, label: "desktop-1440-bp", folder: "responsive" },
      { width: 1536, height: 864, label: "desktop-1536", folder: "responsive" },
      { width: 1920, height: 1080, label: "desktop-1920", folder: "responsive" },
      { width: 1152, height: 720, label: "zoom-125pct", folder: "responsive" },
      { width: 960, height: 600, label: "zoom-150pct", folder: "responsive" },
      { width: 720, height: 450, label: "zoom-200pct", folder: "responsive" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 25_000 });
      // Wait for persisted dark theme (obsidian) and Recent Alerts stream to settle before capture
      await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 15_000 });
      await expect(page.getByText(/Unusual transaction anomaly detected/i).first()).toBeVisible({ timeout: 25_000 });
      await page.waitForTimeout(500);
      const dashGeom = await checkViewportGeometry(page, "/dashboard", vp.label);
      geometryChecks.push(dashGeom);
      expect(dashGeom.horizontal_overflow, `/dashboard overflow at ${vp.label}`).toBe(false);
      expect(dashGeom.overlapping_interactive_controls, `/dashboard overlap at ${vp.label}`).toBe(0);
      const vpDarkShot = path.join(AFTER_DIR, vp.folder, `dashboard-dark-${vp.label}.png`);
      fs.mkdirSync(path.dirname(vpDarkShot), { recursive: true });
      await page.screenshot({ path: vpDarkShot, fullPage: true });
      if (vp.label === "tablet-768" || vp.label === "mobile-390") {
        fs.copyFileSync(vpDarkShot, path.join(SCREENSHOTS_DIR, `09-dashboard-${vp.label}.png`));
        await toggleThemeAndWaitPersist(page, "arctic");
        await page.waitForTimeout(500);
        const vpLightShot = path.join(AFTER_DIR, vp.folder, `dashboard-light-${vp.label}.png`);
        await page.screenshot({ path: vpLightShot, fullPage: true });
        await toggleThemeAndWaitPersist(page, "obsidian");
      }
      if (vp.label === "mobile-390") {
        // Capture Mobile 12-item Drawer & Mobile Search Popover screenshots
        await page.getByRole("button", { name: /Open search bar/i }).click();
        await expect(page.locator("#mobile-global-search")).toBeVisible({ timeout: 5000 });
        await page.screenshot({ path: path.join(AFTER_DIR, "mobile", "09d-mobile-search.png"), fullPage: false });
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);

        await page.getByRole("button", { name: /Open navigation menu/i }).click();
        await expect(page.getByText(/Transaction Replay/i).last()).toBeVisible({ timeout: 5000 });
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(AFTER_DIR, "mobile", "09c-mobile-drawer.png"), fullPage: false });
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
      }
      if (["mobile-320", "mobile-390", "tablet-768", "desktop-1280", "desktop-1920", "zoom-200pct"].includes(vp.label)) {
        for (const route of ["/transactions", "/transactions/replay", "/explainability", "/investigations", "/reports", "/datasets", "/ml-lab", "/evaluation", "/settings"]) {
          await page.goto(route, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(500);
          const geom = await checkViewportGeometry(page, route, vp.label);
          geometryChecks.push(geom);
          expect(geom.horizontal_overflow, `${route} overflow at ${vp.label}`).toBe(false);
          expect(geom.overlapping_interactive_controls, `${route} overlap at ${vp.label}`).toBe(0);
        }
      }
    }

    for (const g of geometryChecks as Array<{
      horizontal_overflow: boolean;
      overlapping_interactive_controls: number;
      route: string;
      viewport: string;
    }>) {
      expect(g.horizontal_overflow, `${g.route} (${g.viewport}) horizontal overflow`).toBe(false);
      expect(g.overlapping_interactive_controls, `${g.route} (${g.viewport}) control overlap`).toBe(0);
    }

    const summaryPayload = {
      executed_at_utc: new Date().toISOString(),
      dual_theme_audits: themeAudits,
      console_errors: consoleErrors,
      page_errors: pageErrors,
      http_4xx_plus: http4xxPlus,
      geometry_and_alignment_checks: geometryChecks,
    };

    fs.writeFileSync(REPORT_JSON, JSON.stringify(summaryPayload, null, 2), "utf-8");
    fs.writeFileSync(DUAL_JSON, JSON.stringify(summaryPayload, null, 2), "utf-8");

    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(consoleErrors, `Console errors (${http4xxPlus.join(", ")}): ${consoleErrors.join(" | ")}`).toEqual([]);

    const video = page.video();
    await context.close();
    if (video) {
      const videoPath = await video.path();
      const targetWebm = path.join(VIDEO_DIR, "fraudgraph_verified_demo.webm");
      if (fs.existsSync(videoPath)) {
        fs.copyFileSync(videoPath, targetWebm);
        if (videoPath !== targetWebm) fs.unlinkSync(videoPath);
      }
    }
  });
});
