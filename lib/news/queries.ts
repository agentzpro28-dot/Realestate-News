import type { SupabaseClient } from "@supabase/supabase-js";

import type { Region } from "@/lib/regions";

import { NEWS_COLUMNS, PAGE_SIZE, type NewsItem } from "./types";

/**
 * One page of a region's feed, newest first.
 * `before` is the created_at of the last item already shown (keyset pagination).
 */
export async function fetchNewsPage(
  client: SupabaseClient,
  region: Region,
  before?: string,
): Promise<NewsItem[]> {
  let query = client
    .from("news")
    .select(NEWS_COLUMNS)
    .eq("region", region)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE);

  if (before) query = query.lt("created_at", before);

  const { data, error } = await query;
  if (error) throw new Error(`fetchNewsPage(${region}) failed: ${error.message}`);
  return (data ?? []) as NewsItem[];
}
