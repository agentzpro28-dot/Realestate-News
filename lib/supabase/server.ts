import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getPublicSupabaseConfig, getServerSupabaseConfig } from "@/lib/env";

let adminClient: SupabaseClient | null = null;

/**
 * Privileged client (secret / service_role key). Bypasses RLS.
 * Used only by the MCP route to write stories and upload images.
 * Returns null when the env vars are missing.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (adminClient) return adminClient;
  const config = getServerSupabaseConfig();
  if (!config) return null;
  adminClient = createClient(config.url, config.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

/**
 * Least-privilege client for server-side reads (publishable / anon key, RLS applies).
 * Returns null when the env vars are missing.
 */
export function getSupabaseServerReader(): SupabaseClient | null {
  const config = getPublicSupabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
