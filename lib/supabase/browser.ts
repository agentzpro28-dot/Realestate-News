"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getPublicSupabaseConfig } from "@/lib/env";

let browserClient: SupabaseClient | null | undefined;

/** Browser singleton (publishable / anon key). Null when env vars are missing. */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (browserClient !== undefined) return browserClient;
  const config = getPublicSupabaseConfig();
  browserClient = config
    ? createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;
  return browserClient;
}
