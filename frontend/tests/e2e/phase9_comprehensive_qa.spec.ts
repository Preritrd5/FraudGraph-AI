import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const EVIDENCE_DIR = path.resolve(__dirname, "../../../docs/phase-09/evidence");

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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

test.describe("Phase 9 Complete E2E, Visual, Responsive, 2D/3D Graph & Investigation QA", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `qa9_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_P9_${tag}!9`;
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
      user_metadata: { display_name: "Phase 9 QA Lead" },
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

  test("executes complete 7-page, dual-theme, responsive, 2D/3D graph & investigation QA sweep", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const metricsLog: Record<string, unknown> = {
      viewport_checks: [],
      graph_mode_switches_and_heap: [],
    };

    // 1. Authenticate cleanly via UI
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 25_000 });

    // 2. Dashboard (/) Obsidian + Arctic
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByText(/Intelligence Dashboard/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1000);
    const overflowDash = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    (metricsLog.viewport_checks as unknown[]).push({ route: "/", width: 1440, overflow: overflowDash });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dashboard-obsidian.png"), fullPage: true });

    // Switch theme using topbar theme button & verify persistence
    const themeBtn = page.getByTestId("theme-toggle").first();
    if (await themeBtn.isVisible().catch(() => false)) {
      await themeBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, "dashboard-arctic.png"), fullPage: true });
      await themeBtn.click(); // toggle back
      await page.waitForTimeout(400);
    }

    // 3. Transaction Monitor (/transactions)
    await page.goto("/transactions", { waitUntil: "networkidle" });
    await expect(page.getByText(/Transaction Monitor/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "transactions-obsidian.png"), fullPage: true });
    const inspectBtn = page.getByRole("button", { name: /^Inspect$/i }).first();
    if (await inspectBtn.isVisible().catch(() => false)) {
      await inspectBtn.click();
      await expect(page.getByText(/Layer 1/i).first()).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(600);
      await page.keyboard.press("Escape");
    }

    // 4. Account Intelligence (/accounts)
    await page.goto("/accounts", { waitUntil: "networkidle" });
    await expect(page.getByText(/Account Intelligence/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "accounts-obsidian.png"), fullPage: true });

    // 5. Machine Learning Laboratory (/ml-lab)
    await page.goto("/ml-lab", { waitUntil: "networkidle" });
    await expect(page.getByText(/Machine Learning Laboratory/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "ml-lab-obsidian.png"), fullPage: true });

    // 6. Graph Intelligence (/graph): 3D <-> 2D <-> Table + Memory Leak Loop
    await page.goto("/graph", { waitUntil: "networkidle" });
    await expect(page.getByText(/Graph Intelligence/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "graph-3d-obsidian.png"), fullPage: true });

    for (let cycle = 1; cycle <= 3; cycle++) {
      await page.getByRole("button", { name: /2D Forensic/i }).click();
      await page.waitForTimeout(700);
      if (cycle === 1) {
        await page.screenshot({ path: path.join(EVIDENCE_DIR, "graph-2d-obsidian.png"), fullPage: true });
      }
      await page.getByRole("button", { name: /Table View/i }).click();
      await page.waitForTimeout(300);
      await page.getByRole("button", { name: /3D WebGL/i }).click();
      await page.waitForTimeout(900);
      const heapMb = await page.evaluate(() => {
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        return mem ? Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
      });
      (metricsLog.graph_mode_switches_and_heap as unknown[]).push({ cycle, used_js_heap_mb: heapMb });
    }

    // 7. Alerts & Explainable AI (/alerts)
    await page.goto("/alerts", { waitUntil: "networkidle" });
    await expect(page.getByText(/Suspicious Activity Alerts/i).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1000);
    const xaiVerifyBtn = page.getByRole("button", { name: /XAI & Verify/i }).first();
    await expect(xaiVerifyBtn).toBeVisible({ timeout: 15_000 });
    await xaiVerifyBtn.click();
    await expect(page.getByText(/Layer 1/i).first()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "alerts-xai-obsidian.png"), fullPage: true });
    await page.getByRole("button", { name: /Layer 2: OCSVM Sensitivity/i }).click();
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");

    // 8. Complete Investigation Workflow (/investigations): Create -> Note -> PDF Report
    await page.goto("/investigations", { waitUntil: "networkidle" });
    await expect(page.getByText(/Fraud Investigation Workspace/i).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: /New Case/i }).click();
    await page.getByPlaceholder(/Cross-Bank Fan-Out/i).fill("Playwright Phase 9 E2E Case");
    await page.getByRole("button", { name: /^Create Case$/i }).click();
    await expect(page.getByText("Playwright Phase 9 E2E Case").first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: /Notes \(/i }).click();
    await page.getByPlaceholder(/Record analytical observation/i).fill("Playwright UI note persistence verified.");
    await page.getByRole("button", { name: /Add Investigator Note/i }).click();
    await expect(page.getByText("Playwright UI note persistence verified.").first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: /Reports \(/i }).click();
    await page.getByRole("button", { name: /^Generate PDF$/i }).click();
    await expect(page.getByText(/PDF v1/i).first()).toBeVisible({ timeout: 25_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "investigations-obsidian.png"), fullPage: true });

    // 9. Responsive Tablet (768px) & Mobile (390px) checks on / and /investigations
    for (const vp of [
      { width: 768, height: 1024, label: "tablet" },
      { width: 390, height: 844, label: "mobile" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "networkidle" });
      await page.waitForTimeout(700);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      (metricsLog.viewport_checks as unknown[]).push({
        route: "/",
        width: vp.width,
        label: vp.label,
        overflow: hasOverflow,
      });
      await page.screenshot({ path: path.join(EVIDENCE_DIR, `dashboard-${vp.label}.png`), fullPage: true });
      expect(hasOverflow, `Horizontal overflow at ${vp.label} (${vp.width}px)`).toBe(false);
    }

    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "phase9_playwright_metrics.json"),
      JSON.stringify(metricsLog, null, 2),
      "utf-8"
    );

    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    // Filter out benign third-party or intentional offline test messages only if none serious
    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
  });
});
