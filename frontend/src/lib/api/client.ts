import { getPublicConfig } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface UserProfileDTO {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}

export interface UserPreferencesDTO {
  user_id: string;
  theme: "obsidian" | "arctic";
  reduced_motion: boolean;
  default_graph_mode: "2d" | "3d";
  graph_node_cap: number;
  updated_at: string;
}

export interface DatasetDTO {
  id: string;
  name: string;
  source_type: string;
  validation_status: string;
  processing_status: string;
  total_rows: number;
  created_at: string;
}

export interface PaginatedDatasetsDTO {
  items: DatasetDTO[];
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

export interface BackgroundJobDTO {
  id: string;
  job_type: string;
  status: string;
  progress_pct: number;
  created_at: string;
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { apiUrl } = getPublicConfig();
  const supabase = getSupabaseBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }

  const res = await fetch(`${apiUrl.replace(/\/$/, "")}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    let code = `HTTP_${res.status}`;
    let msg = `API request failed with status ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.error) {
        code = errBody.error.code || code;
        msg = errBody.error.message || msg;
      }
    } catch {
      // Non-JSON error body
    }
    if (res.status === 401 && session) {
      await supabase.auth.signOut();
    }
    throw new ApiClientError(res.status, code, msg);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const backendApi = {
  getProfile: () => apiFetch<UserProfileDTO>("/api/v1/profile"),
  updateProfile: (displayName: string) =>
    apiFetch<UserProfileDTO>("/api/v1/profile", {
      method: "PATCH",
      body: JSON.stringify({ display_name: displayName }),
    }),
  getPreferences: () => apiFetch<UserPreferencesDTO>("/api/v1/preferences"),
  updatePreferences: (
    patch: Partial<
      Pick<
        UserPreferencesDTO,
        "theme" | "reduced_motion" | "default_graph_mode" | "graph_node_cap"
      >
    >
  ) =>
    apiFetch<UserPreferencesDTO>("/api/v1/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  listDatasets: () => apiFetch<PaginatedDatasetsDTO>("/api/v1/datasets"),
  listJobs: () => apiFetch<BackgroundJobDTO[]>("/api/v1/jobs"),
};
