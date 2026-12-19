import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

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

test.describe("Simplified Auth Flow Verification (Create Account -> Sign In -> Dashboard)", () => {
  const env = readRootEnv();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
  const secretKey = env.SUPABASE_SECRET_KEY || "";
  const apiBase = (env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const createdUserIds: string[] = [];

  test.afterAll(async () => {
    if (!supabaseUrl || !secretKey || createdUserIds.length === 0) return;
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid).catch(() => null);
    }
  });

  test("validates simplified register/login forms, password visibility toggle, errors, redirect, session & RLS", async ({
    browser,
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      const text = msg.text();
      if (
        msg.type() === "error" &&
        !text.includes("status of 400") &&
        !text.includes("status of 422") &&
        !text.includes("status of 429")
      ) {
        consoleErrors.push(text);
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Check hosted Supabase mailer_autoconfirm flag first (factual diagnostic)
    const settingsRes = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
    });
    const authSettings = (await settingsRes.json()) as {
      mailer_autoconfirm?: boolean;
      disable_signup?: boolean;
      external?: { email?: boolean };
    };
    expect(authSettings.external?.email).toBe(true);
    expect(authSettings.disable_signup).toBe(false);

    // 1. Register form validation + zero verification-pending / OTP / magic-link UI
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Full Name")).toBeVisible();
    await expect(page.getByLabel("Email Address")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Confirm Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Create Account$/i })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /^Sign in$/i })).toHaveCount(1);
    await expect(page.getByText(/Check your inbox|OTP|Magic Link|Resend verification/i)).toHaveCount(0);

    // Password mismatch validation
    await page.getByLabel("Full Name").fill("Simp Auth Tester");
    await page.getByLabel("Email Address").fill("mismatch_test@example.com");
    await page.getByLabel("Password", { exact: true }).fill("ValidPass123!");
    await page.getByLabel("Confirm Password", { exact: true }).fill("DifferentPass123!");
    await page.getByRole("button", { name: /^Create Account$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Passwords do not match/i);

    // Show/hide password toggle works on Password field
    const toggleBtns = page.getByRole("button", { name: /Show password/i });
    expect(await toggleBtns.count()).toBeGreaterThanOrEqual(1);
    await toggleBtns.first().click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");

    // 2. Test live supabase.auth.signUp() behavior
    const tag = `simp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const signupEmail = `fg.qa.${tag}@gmail.com`;
    const signupPass = `FG_Simp_${tag}!9`;
    await page.getByLabel("Email Address").fill(signupEmail);
    await page.getByLabel("Confirm Password", { exact: true }).fill("ValidPass123!");
    await page.getByLabel("Password", { exact: true }).fill(signupPass);
    await page.getByLabel("Confirm Password", { exact: true }).fill(signupPass);
    await page.getByRole("button", { name: /^Create Account$/i }).click();

    // Admin lookup to track created user for cleanup
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (authSettings.mailer_autoconfirm) {
      // Full browser flow: CREATE ACCOUNT -> SIGN IN -> INTELLIGENCE DASHBOARD
      await expect(page).toHaveURL(/\/login\?registered=1/, { timeout: 20_000 });
      await expect(page.getByText(/Account created successfully\. Please sign in\./i)).toBeVisible();
    } else {
      // Hosted Supabase has Confirm email enabled -> verify zero "Verify Your Email" / inbox screen
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Confirm email|email rate limit exceeded/i, { timeout: 15_000 });
      await expect(page.getByText(/Verify Your Email|Check your inbox/i)).toHaveCount(0);
    }

    // Track signup user for cleanup (and if mailer_autoconfirm=false, provision confirmed test user cleanly via admin for remaining E2E steps)
    const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
    const foundSignup = listed?.users.find((u) => u.email?.toLowerCase() === signupEmail);
    if (foundSignup) createdUserIds.push(foundSignup.id);

    // 3. Duplicate email handling (using confirmed admin test user)
    const userAEmail = `fg.qa.a.${tag}@gmail.com`;
    const userBEmail = `fg.qa.b.${tag}@gmail.com`;
    const passAB = `FG_AB_${tag}!9`;
    const { data: userARes } = await admin.auth.admin.createUser({
      email: userAEmail,
      password: passAB,
      email_confirm: true,
      user_metadata: { display_name: "Simplified Analyst A" },
    });
    const { data: userBRes } = await admin.auth.admin.createUser({
      email: userBEmail,
      password: passAB,
      email_confirm: true,
      user_metadata: { display_name: "Simplified Analyst B" },
    });
    if (!userARes.user || !userBRes.user) throw new Error("Failed creating A/B test users");
    createdUserIds.push(userARes.user.id, userBRes.user.id);

    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Full Name").fill("Duplicate Check");
    await page.getByLabel("Email Address").fill(userAEmail);
    await page.getByLabel("Password", { exact: true }).fill(passAB);
    await page.getByLabel("Confirm Password", { exact: true }).fill(passAB);
    await page.getByRole("button", { name: /^Create Account$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/already exists|email rate limit exceeded/i, { timeout: 15_000 });

    // 4. Sign In page: structure, show/hide toggle, invalid credentials, success redirect to Intelligence Dashboard
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /^Sign In$/i })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Create Account/i })).toHaveCount(1);
    await expect(page.getByText(/Email verification is pending/i)).toHaveCount(0);

    // Invalid password
    await page.getByLabel("Email Address").fill(userAEmail);
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword!1");
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Invalid email or password/i, { timeout: 15_000 });

    // Password show/hide toggle on Sign In
    await page.getByRole("button", { name: /Show password/i }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: /Hide password/i }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");

    // Valid Sign In -> redirects cleanly to Intelligence Dashboard (/dashboard)
    await page.getByLabel("Password", { exact: true }).fill(passAB);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /^Dashboard$/i })).toBeVisible({ timeout: 20_000 });

    // Verify Theme preservation (wait for DB preference sync, toggle, reload -> persisted) and Profile Creation
    await page.waitForTimeout(900);
    const currentTheme = await page.locator("html").getAttribute("data-theme");
    const nextTheme = currentTheme === "obsidian" ? "arctic" : "obsidian";
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", nextTheme, { timeout: 10_000 });
    await page.waitForTimeout(900);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(900);
    await expect(page.locator("html")).toHaveAttribute("data-theme", nextTheme, { timeout: 10_000 });

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Display Name")).toHaveValue("Simplified Analyst A", { timeout: 15_000 });

    // Mobile responsiveness check (390x844) on /login & /register & /
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    for (const r of ["/login", "/register", "/"]) {
      await mobilePage.goto(r, { waitUntil: "domcontentloaded" });
      await mobilePage.waitForTimeout(300);
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(overflow, `Mobile 390 overflow on ${r}`).toBe(false);
    }
    await mobileCtx.close();

    // RLS isolation test: User A creates a case, User B cannot read User A's case
    const anonClientA = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const anonClientB = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signA } = await anonClientA.auth.signInWithPassword({ email: userAEmail, password: passAB });
    const { data: signB } = await anonClientB.auth.signInWithPassword({ email: userBEmail, password: passAB });
    const tokenA = signA.session?.access_token;
    const tokenB = signB.session?.access_token;
    expect(tokenA && tokenB).toBeTruthy();

    const createCaseRes = await fetch(`${apiBase}/api/v1/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: "RLS Isolation Auth Check", priority: "Medium" }),
    });
    expect(createCaseRes.ok).toBe(true);
    const createdCase = (await createCaseRes.json()) as { id: string };
    const crossReadRes = await fetch(`${apiBase}/api/v1/cases/${createdCase.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect([403, 404]).toContain(crossReadRes.status);

    // Clean Sign Out via Account Menu & protected routes redirect to /login
    await page.getByTestId("sidebar-account-trigger").first().click();
    await page.getByRole("menuitem", { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
    await page.goto("/investigations", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?next=%2Finvestigations&reason=auth_required/, { timeout: 15_000 });

    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
  });
});
