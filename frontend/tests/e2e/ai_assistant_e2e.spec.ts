import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "../../..");
const EVIDENCE_DIR = path.join(ROOT, "docs", "design", "evidence", "ai-assistant");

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

test.describe("Gemini AI Assistant, Floating Sparkles Copilot & /ai-assistant Workspace E2E", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const tag = `ai_e2e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_AI_${tag}!9`;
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
      user_metadata: { display_name: "AI Copilot QA" },
    });
    if (error || !data.user) {
      throw new Error(`Failed provisioning AI E2E user: ${error?.message}`);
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

  test("verifies public boundary, Light/Dark Sparkles launcher, real Gemini streaming, shared state, CRUD, page context & mobile", async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "light",
    });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // 1. Public Landing Page must NOT show floating authenticated copilot & must show 13 modules
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("floating-ai-launcher")).toHaveCount(0);
    await expect(page.getByText(/13 Modules/i).first()).toBeVisible();
    await expect(page.getByText(/AI Financial Intelligence Copilot/i).first()).toBeVisible();
    await page.getByRole("tab", { name: /^AI Assistant$/i }).click();
    await expect(page.getByText(/Illustrative Copilot Prompt/i)).toBeVisible();

    // Unauthenticated access to /ai-assistant must redirect cleanly to login
    await page.goto("/ai-assistant", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?next=%2Fai-assistant&reason=auth_required/, { timeout: 15_000 });

    // 2. Sign In -> resumes to /ai-assistant, then inspect Dashboard Sparkles Launcher
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/ai-assistant$/, { timeout: 25_000 });
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/CL-0001/i).first()).toBeVisible({ timeout: 45_000 });

    // Ensure Light theme (Soft Grey & Violet) first
    if ((await page.locator("html").getAttribute("data-theme")) !== "arctic") {
      await page.getByTestId("theme-toggle").first().click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "arctic", { timeout: 10_000 });
    }
    await page.waitForTimeout(400);

    const lightLauncher = page.getByTestId("floating-ai-launcher");
    await expect(lightLauncher).toBeVisible();
    const lightLauncherMetrics = await lightLauncher.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        width: Math.round(r.width),
        height: Math.round(r.height),
        bottomOffset: Math.round(window.innerHeight - r.bottom),
        rightOffset: Math.round(window.innerWidth - r.right),
        bg: s.backgroundColor,
        color: s.color,
        radius: parseFloat(s.borderTopLeftRadius),
      };
    });
    expect(lightLauncherMetrics.width).toBe(60);
    expect(lightLauncherMetrics.height).toBe(60);
    expect(lightLauncherMetrics.bottomOffset).toBe(24);
    expect(lightLauncherMetrics.rightOffset).toBe(24);
    expect(lightLauncherMetrics.bg).toBe("rgb(118, 86, 181)");
    expect(lightLauncherMetrics.color).toBe("rgb(255, 255, 255)");
    expect(lightLauncherMetrics.radius).toBeGreaterThanOrEqual(9999);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-floating-sparkles-launcher.png"), fullPage: false });

    // 3. Open Floating Panel & Send Genuine Gemini Dashboard Summary Request
    await lightLauncher.click();
    const panel = page.locator("#floating-ai-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/Intelligence Dashboard/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-floating-assistant-open.png"), fullPage: false });

    const composer = panel.getByPlaceholder("Ask FraudGraph AI...");
    await composer.fill("Summarize the current FraudGraph AI dashboard metrics and active model concisely.");
    await composer.press("Enter");

    await expect(panel.getByText(/AI-generated insights require analyst verification/i)).toBeVisible();
    await expect(panel.getByRole("button", { name: /^Stop generation$/i })).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByRole("button", { name: /Regenerate response/i }).first()).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByText(/100,000|100000|One-Class SVM/i).first()).toBeVisible();
    await expect(panel.getByText(/Verified Evidence References/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-floating-streamed-response.png"), fullPage: false });

    // Type unsent draft -> Expand to Full AI Assistant Workspace & verify shared conversation + draft!
    await composer.fill("Check draft preserved across transition");
    await panel.getByRole("button", { name: /Expand to full AI Assistant workspace/i }).click();
    await expect(page).toHaveURL(/\/ai-assistant$/, { timeout: 15_000 });
    await expect(page.getByTestId("floating-ai-launcher")).toHaveCount(0);

    const workspaceComposer = page.getByPlaceholder("Ask FraudGraph AI...");
    await expect(workspaceComposer).toHaveValue("Check draft preserved across transition");
    await expect(page.getByText(/Verified Evidence References/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "light-ai-workspace.png"), fullPage: false });

    // 4. Reload Persistence + Switch to Dark Theme (preserves messages & draft!)
    await workspaceComposer.fill("");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /^AI Assistant$/i })).toBeVisible({ timeout: 25_000 });
    // Select first conversation from history after reload & verify saved messages exist
    const historyRegion = page.getByRole("region", { name: "Conversation History" });
    await expect(historyRegion.locator("button").filter({ hasText: /Summarize the current/i }).first()).toBeVisible({ timeout: 15_000 });
    await historyRegion.locator("button").filter({ hasText: /Summarize the current/i }).first().click();
    await expect(page.getByText(/Verified Evidence References/i).first()).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian", { timeout: 10_000 });
    await expect(page.getByText(/Verified Evidence References/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-ai-workspace.png"), fullPage: false });

    // Test Rename, Copy, Regenerate & Delete Conversation
    await historyRegion.getByRole("button", { name: /^Rename/i }).first().click();
    const renameInput = historyRegion.getByLabel("Edit conversation title");
    await renameInput.fill("Audited Dashboard Thread");
    await historyRegion.getByRole("button", { name: /Save title/i }).click();
    await expect(historyRegion.getByText("Audited Dashboard Thread")).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: /Copy response/i }).first().click();
    await expect(page.getByText("Copied").first()).toBeVisible({ timeout: 5_000 });

    // Regenerate without duplicating user message
    const userMsgCountBefore = await page.locator("div.justify-end > div").count();
    await page.getByRole("button", { name: /Regenerate response/i }).first().click();
    await expect(page.getByRole("button", { name: /Regenerate response/i }).first()).toBeVisible({ timeout: 60_000 });
    const userMsgCountAfter = await page.locator("div.justify-end > div").count();
    expect(userMsgCountAfter).toBe(userMsgCountBefore);

    // 5. Verify Dark Amber Floating Sparkles Launcher & Page-Aware Context on /explainability
    await page.goto("/explainability", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("floating-ai-launcher")).toBeVisible({ timeout: 25_000 });
    const darkLauncherMetrics = await page.getByTestId("floating-ai-launcher").evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color };
    });
    expect(darkLauncherMetrics.bg).toBe("rgb(234, 179, 8)");
    expect(darkLauncherMetrics.color).toBe("rgb(20, 20, 20)");
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-floating-sparkles-launcher.png"), fullPage: false });

    await page.getByTestId("floating-ai-launcher").click();
    await expect(page.locator("#floating-ai-panel").getByText(/XAI Dossier/i).first()).toBeVisible({ timeout: 25_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "dark-floating-xai-context.png"), fullPage: false });

    // Minimize panel
    await page.getByRole("button", { name: /Minimize assistant panel/i }).click();
    await expect(page.locator("#floating-ai-panel")).toHaveCount(0);

    // 6. Responsive Mobile 390x844 Check + Clean Delete Conversation
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("floating-ai-launcher").click();
    await expect(page.locator("#floating-ai-panel")).toBeVisible();
    const mobilePanelOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(mobilePanelOverflow).toBe(false);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "mobile-floating-assistant.png"), fullPage: false });
    await page.keyboard.press("Escape");

    await page.goto("/ai-assistant", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Open conversation history/i }).click();
    await expect(page.getByText("Audited Dashboard Thread").last()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "mobile-ai-workspace-history.png"), fullPage: false });

    // Delete conversation cleanly via UI confirmation modal
    await page.getByRole("button", { name: /Delete Audited Dashboard Thread/i }).last().click();
    await page.getByRole("button", { name: /Delete Conversation/i }).click();
    await expect(page.getByText("Audited Dashboard Thread")).toHaveCount(0, { timeout: 10_000 });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await context.close();
  });
});
