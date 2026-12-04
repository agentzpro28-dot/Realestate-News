import type { NewsItem } from "./types";

export type DateGroup = { date: string; items: NewsItem[] };

function newestFirst(a: NewsItem, b: NewsItem): number {
  if (a.news_date !== b.news_date) return a.news_date < b.news_date ? 1 : -1;
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

/** Keep only the public NewsItem fields (realtime payloads carry extra columns). */
export function toNewsItem(row: Record<string, unknown>): NewsItem {
  return {
    id: String(row.id),
    region: row.region as NewsItem["region"],
    category: (row.category as string | null) ?? null,
    title: String(row.title ?? ""),
    summary: String(row.summary ?? ""),
    image_url: String(row.image_url ?? ""),
    link: String(row.link ?? ""),
    news_date: String(row.news_date ?? ""),
    created_at: String(row.created_at ?? ""),
  };
}

/** Merge new rows into a feed: dedupe by id (incoming wins), newest first. */
export function mergeNews(current: NewsItem[], incoming: NewsItem[]): NewsItem[] {
  const byId = new Map<string, NewsItem>();
  for (const item of current) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()].sort(newestFirst);
}

/** Group an already-sorted feed by IST date, newest date first. */
export function groupByDate(items: NewsItem[]): DateGroup[] {
  const groups: DateGroup[] = [];
  for (const item of [...items].sort(newestFirst)) {
    const last = groups.at(-1);
    if (last && last.date === item.news_date) last.items.push(item);
    else groups.push({ date: item.news_date, items: [item] });
  }
  return groups;
}
