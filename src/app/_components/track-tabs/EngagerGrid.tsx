"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/utils";
import { api, type RouterOutputs } from "@/trpc/react";

type Page = RouterOutputs["tracks"]["engagers"];

/** People who liked / reposted a track: 180 px avatars with their follower counts, a PRO badge next to Pro names. */
export function EngagerGrid({ trackId, collectionId, kind, initial }: { trackId?: string; collectionId?: string; kind: "likes" | "reposts"; initial: Page }) {
  const utils = api.useUtils();
  const [items, setItems] = useState(initial.items);
  const [next, setNext] = useState(initial.nextOffset);
  const [loading, setLoading] = useState(false);

  const more = async () => {
    if (next === null) return;
    setLoading(true);
    try {
      const page = collectionId ? await utils.collections.engagers.fetch({ collectionId, kind, offset: next }) : await utils.tracks.engagers.fetch({ trackId: trackId!, kind, offset: next });
      setItems((current) => [...current, ...page.items.filter((p) => !current.some((c) => c.id === p.id))]);
      setNext(page.nextOffset);
    } finally {
      setLoading(false);
    }
  };

  if (initial.hidden) return <p className="rounded border border-dashed border-zinc-800 px-6 py-16 text-center text-sm text-zinc-400">The creator keeps these stats private.</p>;
  if (items.length === 0) return <p className="rounded border border-dashed border-zinc-800 px-6 py-16 text-center text-sm text-zinc-400">{kind === "likes" ? "No likes to show yet." : "No reposts to show yet."}</p>;
  return (
    <div>
      <ul aria-label={kind === "likes" ? "People who liked this" : "People who reposted this"} className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-6">
        {items.map((user) => (
          <li key={user.id} className="text-center">
            <Link href={`/${user.username}`} aria-label={user.name} className="mx-auto block h-[180px] w-[180px] max-w-full overflow-hidden rounded-full bg-zinc-800 bg-cover bg-center" style={user.image ? { backgroundImage: `url("${user.image}")` } : undefined}>
              {user.image ? null : <span className="flex h-full items-center justify-center text-5xl font-bold text-zinc-500">{user.name.charAt(0)}</span>}
            </Link>
            <p className="mt-3 flex items-center justify-center gap-1.5">
              <Link href={`/${user.username}`} className="truncate text-sm font-semibold hover:text-orange-400">{user.name}</Link>
              {user.pro ? <span className="rounded bg-orange-700 px-1.5 py-0.5 text-[10px] font-bold text-white">PRO</span> : null}
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">{formatCount(user.followerCount)} {user.followerCount === 1 ? "follower" : "followers"}</p>
          </li>
        ))}
      </ul>
      {next !== null && (
        <div className="py-6 text-center">
          <Button type="button" variant="outline" disabled={loading} onClick={() => void more()} className="border-zinc-700 bg-transparent text-white hover:bg-zinc-800">{loading ? "Loading..." : "Load more"}</Button>
        </div>
      )}
    </div>
  );
}
