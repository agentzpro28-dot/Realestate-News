import { describe, expect, it } from "vitest";

import { formatLongDate, istDate, previousDate } from "@/lib/date";
import { normalizeLink } from "@/lib/mcp/link";
import { groupByDate, mergeNews } from "@/lib/news/group";
import type { NewsItem } from "@/lib/news/types";
import { normalizeRegion } from "@/lib/regions";

describe("normalizeRegion", () => {
  it.each([
    ["Tamil Nadu", "tamilnadu"],
    ["TN", "tamilnadu"],
    ["tamil-nadu", "tamilnadu"],
    [" TAMIL_NADU ", "tamilnadu"],
    ["India", "india"],
    ["INDIA", "india"],
    ["World", "world"],
    ["global", "world"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeRegion(input)).toBe(expected);
  });

  it.each(["Kerala", "", "usa", 42, null, undefined])("rejects %s", (input) => {
    expect(normalizeRegion(input)).toBeNull();
  });
});

describe("normalizeLink", () => {
  it("strips tracking params and fragments", () => {
    expect(normalizeLink(" https://News.example.com/a/b?utm_source=x&id=7&fbclid=y#top ")).toBe(
      "https://news.example.com/a/b?id=7",
    );
  });

  it("drops an empty query string", () => {
    expect(normalizeLink("https://example.com/story?utm_medium=social")).toBe("https://example.com/story");
  });

  it.each(["ftp://example.com/x", "javascript:alert(1)", "not a url", "https://localhost/x", "https://user:pw@example.com/", ""])(
    "rejects %s",
    (input) => {
      expect(normalizeLink(input)).toBeNull();
    },
  );
});

describe("dates", () => {
  it("uses the IST calendar day", () => {
    // 20:00 UTC on 3 Dec = 01:30 IST on 4 Dec
    expect(istDate(new Date("2026-12-03T20:00:00Z"))).toBe("2026-12-04");
    expect(istDate(new Date("2026-12-03T18:00:00Z"))).toBe("2026-12-03");
  });

  it("previousDate crosses month and year boundaries", () => {
    expect(previousDate("2026-12-01")).toBe("2026-11-30");
    expect(previousDate("2027-01-01")).toBe("2026-12-31");
  });

  it("formats a long date deterministically", () => {
    expect(formatLongDate("2026-12-04")).toContain("4 December 2026");
  });
});

function item(id: string, news_date: string, created_at: string): NewsItem {
  return {
    id,
    region: "india",
    category: null,
    title: id,
    summary: "s",
    image_url: "https://x.supabase.co/a.webp",
    link: `https://example.com/${id}`,
    news_date,
    created_at,
  };
}

describe("feed ordering", () => {
  const a = item("a", "2026-12-03", "2026-12-03T03:00:00Z");
  const b = item("b", "2026-12-04", "2026-12-04T03:00:00Z");
  const c = item("c", "2026-12-04", "2026-12-04T03:05:00Z");

  it("groups by date, newest date first, newest story first", () => {
    const groups = groupByDate([a, b, c]);
    expect(groups.map((g) => g.date)).toEqual(["2026-12-04", "2026-12-03"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["c", "b"]);
  });

  it("merges realtime rows without duplicates", () => {
    const updatedB = { ...b, title: "updated" };
    const merged = mergeNews([b, a], [c, updatedB]);
    expect(merged.map((i) => i.id)).toEqual(["c", "b", "a"]);
    expect(merged[1].title).toBe("updated");
  });
});
