import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { Region } from "@/lib/regions";
import { getSupabaseServerReader } from "@/lib/supabase/server";

import { fetchNewsPage } from "./queries";
import { newsTag, type FeedPage } from "./types";

/**
 * First page of a region's feed, cached per region.
 * - Revalidated on demand by the MCP route (revalidateTag) after every save.
 * - Falls back to a 1-minute background refresh.
 * - Failures and a missing config are cached only for seconds, so they recover quickly.
 */
export async function getLatestNews(region: Region): Promise<FeedPage> {
  "use cache";
  cacheTag(newsTag(region));

  const client = getSupabaseServerReader();
  if (!client) {
    cacheLife("seconds");
    return { items: [], status: "not_configured" };
  }

  try {
    const items = await fetchNewsPage(client, region);
    cacheLife("minutes");
    return { items, status: "ok" };
  } catch (error) {
    console.error(JSON.stringify({ event: "feed_load_failed", region, error: String(error) }));
    cacheLife("seconds");
    return { items: [], status: "error" };
  }
}
