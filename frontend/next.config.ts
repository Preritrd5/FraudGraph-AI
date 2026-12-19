import fs from "fs";
import path from "path";
import type { NextConfig } from "next";

const ALLOWED_PUBLIC_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_API_URL",
] as const;

function loadRootPublicEnv(): Record<string, string> {
  const result: Record<string, string> = {};
  const rootEnvPath = path.resolve(__dirname, "..", ".env");
  if (fs.existsSync(rootEnvPath)) {
    const content = fs.readFileSync(rootEnvPath, "utf-8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (
        (ALLOWED_PUBLIC_KEYS as readonly string[]).includes(key) &&
        !process.env[key]
      ) {
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        result[key] = val;
      }
    }
  }
  for (const key of ALLOWED_PUBLIC_KEYS) {
    if (process.env[key]) {
      result[key] = process.env[key] as string;
    }
  }
  return result;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  env: loadRootPublicEnv(),
};

export default nextConfig;
