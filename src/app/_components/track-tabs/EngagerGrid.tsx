"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { UserCard } from "@/components/UserCard";
import { api, type RouterOutputs } from "@/trpc/react";

type Page = RouterOutputs["tracks"]["engagers"];

/** People who liked / reposted a track or set, as the same user cards as Following, with a PRO badge next to Pro names. */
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
      <ul aria-label={kind === "likes" ? "People who liked this" : "People who reposted this"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((user) => <UserCard key={user.id} user={user} />)}
      </ul>
      {next !== null && (
        <div className="py-6 text-center">
          <Button type="button" variant="outline" disabled={loading} onClick={() => void more()} className="border-zinc-700 bg-transparent text-white hover:bg-zinc-800">{loading ? "Loading..." : "Load more"}</Button>
        </div>
      )}
    </div>
  );
}
