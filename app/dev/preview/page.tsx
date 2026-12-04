import { notFound } from "next/navigation";

import { NewsFeed } from "@/components/NewsFeed";
import type { NewsItem } from "@/lib/news/types";

/**
 * DEV-ONLY design preview of the feed with fixture data (no Supabase needed).
 * Used to check the card against the reference design with Playwright.
 * Returns 404 in production builds.
 */

const LONG =
  "The Tamil Nadu government has approved the second phase of the Chennai Metro corridor along the Old Mahabalipuram Road, a move expected to lift land values across Sholinganallur, Navalur and Kelambakkam. Developers say enquiries for mid-segment apartments near the proposed stations have risen sharply since the announcement, and several projects have revised launch prices upward. Analysts caution that buyers should verify RERA approvals and completion timelines before committing to under-construction units.";

const PREVIEW_ITEMS: NewsItem[] = [
  {
    id: "00000000-0000-4000-8000-000000000003",
    region: "tamilnadu",
    category: null,
    title: "Chennai Metro Phase 2 approval lifts OMR property demand",
    summary: LONG,
    image_url: "/dev-preview/1.svg",
    link: "https://example.com/chennai-metro-phase-2",
    news_date: "2026-12-04",
    created_at: "2026-12-04T03:10:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    region: "tamilnadu",
    category: "Market",
    title: "Housing sales in Coimbatore rise 18% in the September quarter",
    summary:
      "Residential sales in Coimbatore grew 18% year on year in the July to September quarter, led by plotted developments and villas on the city's eastern fringe.",
    image_url: "/dev-preview/2.svg",
    link: "https://example.com/coimbatore-sales",
    news_date: "2026-12-04",
    created_at: "2026-12-04T03:05:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000001",
    region: "tamilnadu",
    category: "Policy",
    title: "TNRERA tightens disclosure rules for project delays",
    summary: LONG,
    image_url: "/dev-preview/3.svg",
    link: "https://example.com/tnrera-disclosure",
    news_date: "2026-12-03",
    created_at: "2026-12-03T03:00:00.000Z",
  },
];

export default function DevPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <NewsFeed region="tamilnadu" initialItems={PREVIEW_ITEMS} status="ok" live={false} />;
}
