"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";
import { REGION_LABELS, REGIONS } from "@/lib/regions";

export function RegionTabs() {
  const pathname = usePathname();

  return (
    <nav aria-label="Regions" className="flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1">
      {REGIONS.map((region) => {
        const href = `/${region}`;
        const active = pathname === href;
        return (
          <Link
            key={region}
            href={href}
            prefetch
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex-1 rounded-full px-4 py-1.5 text-center text-sm font-medium whitespace-nowrap transition-colors sm:flex-none",
              active ? "bg-violet-600 text-white shadow" : "text-zinc-400 hover:bg-white/5 hover:text-white",
            )}
          >
            {REGION_LABELS[region]}
          </Link>
        );
      })}
    </nav>
  );
}
