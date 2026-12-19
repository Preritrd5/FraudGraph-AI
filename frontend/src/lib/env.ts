/**
 * Public frontend environment configuration validator.
 * Strictly accesses NEXT_PUBLIC_* variables only—never server secrets.
 */

export interface PublicFrontendConfig {
  appUrl: string;
  apiUrl: string;
  supabaseUrl: string;
  supabasePublishableKeyConfigured: boolean;
}

export function getPublicConfig(): PublicFrontendConfig {
  return {
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    supabasePublishableKeyConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    ),
  };
}
