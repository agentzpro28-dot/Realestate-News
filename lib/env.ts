/**
 * Supabase settings. Both key spellings are accepted because new Supabase
 * projects show "publishable / secret" keys while older ones show
 * "anon / service_role". Either pair works with supabase-js.
 *
 * NEXT_PUBLIC_* values must be read with literal `process.env.X` access so
 * Next.js can inline them into the browser bundle.
 */

export type PublicSupabaseConfig = { url: string; key: string };
export type ServerSupabaseConfig = { url: string; secretKey: string };

export function getPublicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function getServerSupabaseConfig(): ServerSupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secretKey) return null;
  return { url, secretKey };
}

/** Hard daily cap per region. Keep in sync with the DB trigger (10). */
export const MAX_STORIES_PER_DAY = 10;

export const NEWS_BUCKET = "news-images";
