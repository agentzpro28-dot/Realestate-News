"use client";

import { useSyncExternalStore } from "react";

import { formatLongDate, istDate, previousDate } from "@/lib/date";

const noopSubscribe = () => () => {};

export function DateGroupHeader({ date, count, headingId }: { date: string; count: number; headingId: string }) {
  // Today's IST date is only known in the browser; the server renders the plain date.
  const today = useSyncExternalStore(noopSubscribe, () => istDate(), () => null);
  const relative = today === date ? "Today" : today && previousDate(today) === date ? "Yesterday" : null;

  return (
    <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-white/5 pb-3">
      <h2 id={headingId} className="text-xl font-semibold text-white sm:text-2xl">
        {relative ?? formatLongDate(date)}
        {relative && <span className="ml-2 text-base font-normal text-zinc-500">{formatLongDate(date)}</span>}
      </h2>
      <span className="shrink-0 text-base text-zinc-500">
        {count} {count === 1 ? "story" : "stories"}
      </span>
    </div>
  );
}
