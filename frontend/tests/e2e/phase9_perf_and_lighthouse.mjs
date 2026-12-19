import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import os from "os";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const EVIDENCE_DIR = path.join(ROOT, "docs", "phase-09", "evidence");
const OUT_FILE = path.join(EVIDENCE_DIR, "lighthouse_and_webgl_benchmarks.json");

function readRootEnv() {
  const envPath = path.join(ROOT, ".env");
  const out = {};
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

async function measureRafFps(page, durationMs = 2000) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        let frames = 0;
        const deltas = [];
        let last = performance.now();
        const start = last;
        function step(now) {
          frames++;
          deltas.push(now - last);
          last = now;
          if (now - start >= ms) {
            const elapsedSec = (now - start) / 1000;
            const sorted = deltas.slice(1).sort((a, b) => a - b);
            const p95FrameMs = sorted[Math.floor(sorted.length * 0.95)] || 0;
            const mem = performance.memory;
            resolve({
              frames,
              elapsed_sec: Number(elapsedSec.toFixed(3)),
              fps: Number((frames / elapsedSec).toFixed(1)),
              p95_frame_ms: Number(p95FrameMs.toFixed(2)),
              used_js_heap_mb: mem ? Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
            });
          } else {
            requestAnimationFrame(step);
          }
        }
        requestAnimationFrame(step);
      }),
    durationMs
  );
}

function summarizeLh(lhr, urlPath, formFactor) {
  const cats = lhr.categories;
  const audits = lhr.audits;
  return {
    route: urlPath,
    formFactor,
    scores: {
      performance: Math.round((cats.performance?.score ?? 0) * 100),
      accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
      best_practices: Math.round((cats["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((cats.seo?.score ?? 0) * 100),
    },
    metrics_ms: {
      fcp: Math.round(audits["first-contentful-paint"]?.numericValue ?? 0),
      lcp: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
      tbt: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
      speed_index: Math.round(audits["speed-index"]?.numericValue ?? 0),
      cls: Number((audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(4)),
    },
  };
}

async function main() {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const env = readRootEnv();
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const tag = `lh9_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}@example.com`;
  const password = `FG_LH9_${tag}!9`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Phase 9 Benchmark Runner" },
  });
  if (error || !data.user) throw new Error(error?.message || "User creation failed");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fg-p9-lh-"));
  const context = await chromium.launchPersistentContext(tmpDir, {
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [
      "--remote-debugging-port=9222",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-sandbox",
    ],
  });

  try {
    const page = context.pages()[0] || (await context.newPage());

    // Authenticate into the persistent profile
    await page.goto("http://127.0.0.1:3000/login", { waitUntil: "networkidle" });
    await page.getByLabel("Investigator Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /Sign In to Command Center/i }).click();
    await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 25_000 });

    // 1. Live Production /graph Rendering Benchmarks across Node Caps (100, 200, 300 real backend nodes)
    const graphBenchmarks = [];
    for (const cap of [100, 200, 300]) {
      const tInit0 = Date.now();
      await page.goto(`http://127.0.0.1:3000/graph`, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      // Adjust Node Render Cap input slider if needed
      const sliders = page.locator('input[type="range"]');
      if ((await sliders.count()) >= 2) {
        await sliders.nth(1).fill(String(cap));
        await page.waitForTimeout(1100);
      }
      const counts = await page.evaluate(() => {
        const text = document.body.innerText;
        const m = text.match(/Visible:\s*(\d+)\s*nodes\s*\/\s*(\d+)\s*edges/i);
        return m ? { nodes: Number(m[1]), edges: Number(m[2]) } : { nodes: null, edges: null };
      });
      const stats3d = await measureRafFps(page, 2200);
      const tInitMs = Date.now() - tInit0;

      await page.getByRole("button", { name: /2D Forensic/i }).click();
      await page.waitForTimeout(900);
      const stats2d = await measureRafFps(page, 2200);

      graphBenchmarks.push({
        requested_cap: cap,
        actual_visible: counts,
        navigation_to_interactive_ms: tInitMs,
        webgl_3d_swiftshader: stats3d,
        cytoscape_2d: stats2d,
      });
    }

    // Navigate page to about:blank before Lighthouse runs on CDP port 9222
    await page.goto("about:blank");

    // 2. Lighthouse Audits (Desktop & Mobile presets)
    const lighthouseResults = [];
    const desktopFlags = {
      port: 9222,
      output: "json",
      logLevel: "error",
      disableStorageReset: true,
      formFactor: "desktop",
      screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
      throttlingMethod: "devtools",
    };
    const mobileFlags = {
      port: 9222,
      output: "json",
      logLevel: "error",
      disableStorageReset: true,
      formFactor: "mobile",
      throttlingMethod: "devtools",
    };

    for (const [route, flags, label] of [
      ["/login", desktopFlags, "desktop"],
      ["/login", mobileFlags, "mobile"],
      ["/", desktopFlags, "desktop"],
      ["/ml-lab", desktopFlags, "desktop"],
      ["/investigations", desktopFlags, "desktop"],
    ]) {
      const res = await lighthouse(`http://127.0.0.1:3000${route}`, flags);
      if (res?.lhr) {
        lighthouseResults.push(summarizeLh(res.lhr, route, label));
      }
    }

    const out = {
      measured_at_utc: new Date().toISOString(),
      environment_note: "Chromium Headless SwiftShader Software WebGL on Windows",
      graph_rendering_benchmarks: graphBenchmarks,
      lighthouse_audits: lighthouseResults,
    };
    fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), "utf-8");
    console.log("WROTE", OUT_FILE);
  } finally {
    await context.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await admin.auth.admin.deleteUser(data.user.id);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
