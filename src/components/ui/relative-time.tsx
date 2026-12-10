"use client";

import { formatDistanceToNow, formatDistanceToNowStrict } from "date-fns";
import { useSyncExternalStore } from "react";

const noop = () => () => undefined;

/**
 * "3 minutes ago" without hydration mismatches (CLEAN-03). The server and the first client render show the absolute
 * UTC date; the relative text appears once mounted, so a minute boundary between the two renders cannot differ.
 */
export function RelativeTime({ date, strict = false, suffix = true, className }: { date: Date | string | number; strict?: boolean; suffix?: boolean; className?: string }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const d = new Date(date);
  const absolute = d.toLocaleDateString("en", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  const relative = (strict ? formatDistanceToNowStrict : formatDistanceToNow)(d, { addSuffix: suffix });
  return (
    <time dateTime={d.toISOString()} title={absolute} className={className} suppressHydrationWarning>
      {mounted ? relative : absolute}
    </time>
  );
}
