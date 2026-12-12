import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export type SupabaseConfigIssue = "missing" | "incomplete" | "invalid-url" | "placeholder-url" | "service-role-key" | null;

function isServiceRoleKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const decoded = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decoded).role === "service_role";
  } catch {
    return false;
  }
}

function getConfigIssue(): SupabaseConfigIssue {
  if (!url && !anonKey) return "missing";
  if (!url || !anonKey) return "incomplete";
  if (url.includes("YOUR-PROJECT")) return "placeholder-url";
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol) || !parsed.hostname) return "invalid-url";
  } catch {
    return "invalid-url";
  }
  if (isServiceRoleKey(anonKey)) return "service-role-key";
  return null;
}

export const supabaseConfigIssue = getConfigIssue();
/** True only when a valid URL and a non-privileged public key are configured. */
export const isSupabaseConfigured = supabaseConfigIssue === null;

// Only the public anon key is ever used in the browser. Row Level Security protects the data.
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;
