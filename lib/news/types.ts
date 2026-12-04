import type { Region } from "@/lib/regions";

export type NewsItem = {
  id: string;
  region: Region;
  category: string | null;
  title: string;
  summary: string;
  image_url: string;
  link: string;
  news_date: string; // YYYY-MM-DD (IST)
  created_at: string; // ISO timestamp
};

export type FeedStatus = "ok" | "not_configured" | "error";

export type FeedPage = { items: NewsItem[]; status: FeedStatus };

export const NEWS_COLUMNS = "id,region,category,title,summary,image_url,link,news_date,created_at";

/** Rows per page: three full days at the 10/day cap. */
export const PAGE_SIZE = 30;

/** Cache tag for a region's feed. The MCP route revalidates it after each save. */
export function newsTag(region: Region): string {
  return `news:${region}`;
}
