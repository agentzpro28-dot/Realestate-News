import type { Metadata } from "next";
import { Suspense } from "react";

import { getLatestNews } from "@/lib/news/feed.server";
import { REGION_LABELS, type Region } from "@/lib/regions";

import { NewsFeed } from "./NewsFeed";

export function regionMetadata(region: Region): Metadata {
  const label = REGION_LABELS[region];
  return {
    title: `${label} real estate news`,
    description: `Today's ${label} real estate news: 5 to 10 fresh stories every morning, newest first.`,
    alternates: { canonical: `/${region}` },
  };
}

async function RegionFeed({ region }: { region: Region }) {
  const page = await getLatestNews(region);
  return <NewsFeed region={region} initialItems={page.items} status={page.status} />;
}

export function RegionPage({ region }: { region: Region }) {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <RegionFeed region={region} />
    </Suspense>
  );
}

export function FeedSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading news">
      <div className="mb-6 h-9 w-72 animate-pulse rounded-lg bg-white/5" />
      <div className="mb-5 h-6 w-56 animate-pulse rounded bg-white/5" />
      <div className="flex flex-col gap-6">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-white/10 bg-card">
            <div className="aspect-[16/9] animate-pulse bg-white/5" />
            <div className="space-y-3 p-5">
              <div className="h-4 w-24 animate-pulse rounded bg-white/5" />
              <div className="h-6 w-4/5 animate-pulse rounded bg-white/5" />
              <div className="h-4 w-full animate-pulse rounded bg-white/5" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-white/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
