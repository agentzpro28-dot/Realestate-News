"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import type { NewsItem } from "@/lib/news/types";

type NewsCardProps = {
  item: NewsItem;
  /** Display position within its day (newest = 1). Not stored, no ranking. */
  position: number;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  isNew?: boolean;
  eager?: boolean;
};

export function NewsCard({ item, position, selected, onToggleSelect, isNew, eager }: NewsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const summaryId = useId();

  // Show "See more" only when the 4-line clamp actually hides text.
  useEffect(() => {
    const el = summaryRef.current;
    if (!el || expanded) return;
    const observer = new ResizeObserver(() => setOverflowing(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, item.summary]);

  return (
    <article
      data-testid="news-card"
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card transition-colors",
        selected ? "border-violet-500 ring-1 ring-violet-500/50" : "border-white/10 hover:border-white/20",
        isNew && "animate-card-in",
      )}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-900">
        <Image
          src={item.image_url}
          alt={item.title}
          fill
          sizes="(min-width: 944px) 896px, 100vw"
          loading={eager ? "eager" : "lazy"}
          className="object-cover"
        />
        <span className="absolute top-4 left-4 rounded-lg bg-violet-600 px-3 py-1 text-sm font-bold text-white shadow-md">
          #{position}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="rounded bg-violet-500/10 px-2.5 py-1 text-xs font-semibold tracking-[0.14em] text-violet-400 uppercase sm:text-[13px]">
            {item.category ?? "Trending"}
          </span>
          <time dateTime={item.news_date} className="text-sm text-zinc-400 tabular-nums sm:text-[15px]">
            {item.news_date}
          </time>
        </div>

        <h3 className="text-xl leading-snug font-semibold text-white sm:text-[28px] sm:leading-tight">{item.title}</h3>

        <p
          ref={summaryRef}
          id={summaryId}
          className={cn(
            "mt-3 text-base leading-relaxed whitespace-pre-line text-zinc-400 sm:text-lg",
            !expanded && "line-clamp-4",
          )}
        >
          {item.summary}
        </p>

        {(overflowing || expanded) && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-controls={summaryId}
            className="mt-2 self-start text-sm font-medium text-violet-400 hover:text-violet-300 sm:text-[15px]"
          >
            {expanded ? "See less ▲" : "See more ▼"}
          </button>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-base font-medium text-violet-400 hover:text-violet-300 sm:text-[17px]"
          >
            Read more
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden="true">
              <path d="M14 4h6v6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M20 4 10 14" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only">(opens original article in a new tab)</span>
          </a>
          <button
            type="button"
            aria-pressed={selected}
            onClick={() => onToggleSelect(item.id)}
            className={cn(
              "rounded-full border px-5 py-2 text-base transition-colors",
              selected
                ? "border-violet-500 bg-violet-600 text-white"
                : "border-white/15 text-zinc-300 hover:border-white/30 hover:text-white",
            )}
          >
            {selected ? "Selected" : "Select"}
          </button>
        </div>
      </div>
    </article>
  );
}
