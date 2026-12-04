"use client";

import { useEffect, useState } from "react";

import type { NewsItem } from "@/lib/news/types";

/** Appears when cards are selected: copy "title + link" for sharing, or clear. */
export function SelectionBar({ items, onClear }: { items: NewsItem[]; onClear: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  if (items.length === 0) return null;

  const copy = async () => {
    const text = items.map((item) => `${item.title}\n${item.link}`).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Selected stories"
      className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit items-center gap-3 rounded-full border border-white/10 bg-zinc-900/95 py-2 pr-2 pl-5 text-sm shadow-2xl shadow-black/50 backdrop-blur"
    >
      <span className="text-zinc-300">
        {items.length} selected
      </span>
      <button
        type="button"
        onClick={copy}
        className="rounded-full bg-violet-600 px-4 py-1.5 font-medium text-white transition-colors hover:bg-violet-500"
      >
        {copied ? "Copied ✓" : "Copy links"}
      </button>
      <button
        type="button"
        onClick={onClear}
        className="rounded-full px-3 py-1.5 text-zinc-400 transition-colors hover:text-white"
      >
        Clear
      </button>
    </div>
  );
}
