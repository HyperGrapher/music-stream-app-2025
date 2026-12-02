"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";


const LINKS = [["/you/library", "Overview"], ["/you/likes", "Likes"], ["/you/sets", "Playlists"], ["/you/albums", "Albums"], ["/you/following", "Following"], ["/you/history", "History"]] as const;

export function LibraryNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Library" className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="chip">{label}</Link>
      ))}
    </nav>
  );
}
