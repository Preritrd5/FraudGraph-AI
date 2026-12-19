import { getPublicConfig } from "@/lib/env";

export interface BackendHealthDTO {
  status: string;
  service: string;
  version: string;
  phase: string;
  environment: string;
  database_status: string;
  ml_model_loaded: boolean;
  graph_engine_ready: boolean;
  credentials_configured: Record<string, boolean>;
  timestamp_utc: string;
}

export async function fetchBackendHealth(
  checkDb = false
): Promise<BackendHealthDTO> {
  const { apiUrl } = getPublicConfig();
  const url = `${apiUrl.replace(/\/$/, "")}/api/v1/health?check_db=${String(checkDb)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Backend health probe returned HTTP ${res.status}`);
  }
  return (await res.json()) as BackendHealthDTO;
}
