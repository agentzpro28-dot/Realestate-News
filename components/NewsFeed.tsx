"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { getPublicSupabaseConfig } from "@/lib/env";
import { groupByDate, mergeNews, toNewsItem } from "@/lib/news/group";
import { fetchNewsPage } from "@/lib/news/queries";
import { PAGE_SIZE, type FeedStatus, type NewsItem } from "@/lib/news/types";
import { REGION_LABELS, type Region } from "@/lib/regions";
import { getSupabaseBrowser } from "@/lib/supabase/browser";

import { DateGroupHeader } from "./DateGroupHeader";
import { NewsCard } from "./NewsCard";
import { SelectionBar } from "./SelectionBar";

type LiveState = "off" | "connecting" | "live" | "offline";

type NewsFeedProps = {
  region: Region;
  initialItems: NewsItem[];
  status: FeedStatus;
  /** Realtime + refresh. Disabled only by the dev preview. */
  live?: boolean;
};

export function NewsFeed({ region, initialItems, status, live = true }: NewsFeedProps) {
  const [items, setItems] = useState(initialItems);
  const [prevInitial, setPrevInitial] = useState(initialItems);
  const [hasMore, setHasMore] = useState(initialItems.length >= PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());
  const [liveState, setLiveState] = useState<LiveState>(() =>
    live && getPublicSupabaseConfig() ? "connecting" : "off",
  );

  // A fresh server render (navigation / revalidation) merges in, never drops loaded pages.
  if (initialItems !== prevInitial) {
    setPrevInitial(initialItems);
    setItems((prev) => mergeNews(prev, initialItems));
  }

  // Realtime: new stories appear without a refresh. Re-sync on (re)subscribe and when the tab is shown again.
  useEffect(() => {
    if (!live) return;
    const client = getSupabaseBrowser();
    if (!client) return;

    let cancelled = false;
    const refresh = async () => {
      try {
        const latest = await fetchNewsPage(client, region);
        if (!cancelled) setItems((prev) => mergeNews(prev, latest));
      } catch {
        // Keep showing what we have; the next event or visibility change retries.
      }
    };

    const channel = client
      .channel(`news-feed-${region}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "news", filter: `region=eq.${region}` },
        (payload) => {
          const item = toNewsItem(payload.new as Record<string, unknown>);
          setItems((prev) => mergeNews(prev, [item]));
          setFreshIds((prev) => new Set(prev).add(item.id));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "news", filter: `region=eq.${region}` },
        (payload) => setItems((prev) => mergeNews(prev, [toNewsItem(payload.new as Record<string, unknown>)])),
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "news" }, (payload) => {
        const id = (payload.old as { id?: string } | null)?.id;
        if (id) setItems((prev) => prev.filter((item) => item.id !== id));
      })
      .subscribe((state) => {
        if (cancelled) return;
        if (state === "SUBSCRIBED") {
          setLiveState("live");
          void refresh();
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          setLiveState("offline");
        }
      });

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void client.removeChannel(channel);
    };
  }, [region, live]);

  const loadMore = useCallback(async () => {
    const client = getSupabaseBrowser();
    const last = items.at(-1);
    if (!client || !last) return;
    setLoadingMore(true);
    setLoadError(null);
    try {
      const older = await fetchNewsPage(client, region, last.created_at);
      setItems((prev) => mergeNews(prev, older));
      setHasMore(older.length >= PAGE_SIZE);
    } catch {
      setLoadError("Could not load older news. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }, [items, region]);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const groups = useMemo(() => groupByDate(items), [items]);
  const selectedItems = useMemo(() => items.filter((item) => selected.has(item.id)), [items, selected]);
  const label = REGION_LABELS[region];

  return (
    <div className={selectedItems.length > 0 ? "pb-24" : undefined}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{label} real estate news</h1>
          <p className="mt-1 text-sm text-zinc-500">Fresh stories every morning · newest at the top</p>
        </div>
        <LiveBadge state={liveState} />
      </div>

      {items.length === 0 ? (
        <EmptyState status={status} label={label} />
      ) : (
        <div className="space-y-10">
          {groups.map((group, groupIndex) => {
            const headingId = `day-${group.date}`;
            return (
              <section key={group.date} aria-labelledby={headingId}>
                <DateGroupHeader date={group.date} count={group.items.length} headingId={headingId} />
                <div className="flex flex-col gap-6">
                  {group.items.map((item, index) => (
                    <NewsCard
                      key={item.id}
                      item={item}
                      position={index + 1}
                      selected={selected.has(item.id)}
                      onToggleSelect={toggleSelect}
                      isNew={freshIds.has(item.id)}
                      eager={groupIndex === 0 && index < 2}
                    />
                  ))}
                </div>
              </section>
            );
          })}

          {hasMore && liveState !== "off" && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded-full border border-white/15 px-5 py-2 text-sm text-zinc-300 transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : "Load older news"}
              </button>
              {loadError && <p className="text-sm text-red-400">{loadError}</p>}
            </div>
          )}
        </div>
      )}

      <SelectionBar items={selectedItems} onClear={() => setSelected(new Set())} />
    </div>
  );
}

function LiveBadge({ state }: { state: LiveState }) {
  if (state === "off") return null;
  const text = state === "live" ? "Live" : state === "connecting" ? "Connecting…" : "Offline · will retry";
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400">
      <span
        className={
          state === "live"
            ? "size-2 animate-pulse rounded-full bg-emerald-400"
            : state === "connecting"
              ? "size-2 rounded-full bg-amber-400"
              : "size-2 rounded-full bg-zinc-500"
        }
        aria-hidden="true"
      />
      {text}
    </span>
  );
}

function EmptyState({ status, label }: { status: FeedStatus; label: string }) {
  const content =
    status === "not_configured"
      ? {
          title: "Supabase is not connected yet",
          body: "Add NEXT_PUBLIC_SUPABASE_URL and the Supabase keys to the environment, then reload.",
        }
      : status === "error"
        ? { title: "Couldn't load the news right now", body: "This page will update automatically. Please check back shortly." }
        : { title: `No ${label} stories yet`, body: "Today's stories arrive every morning and appear here instantly." };

  return (
    <div className="rounded-xl border border-dashed border-white/10 px-6 py-16 text-center">
      <p className="text-base font-medium text-zinc-200">{content.title}</p>
      <p className="mt-2 text-sm text-zinc-500">{content.body}</p>
    </div>
  );
}
