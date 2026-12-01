"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserCard } from "@/components/UserCard";
import { api, type RouterOutputs } from "@/trpc/react";

type Page = RouterOutputs["profiles"]["follows"];

/** Followers / following as a grid of user cards (FO-3), paginated; "following" has a filter box. */
export function UserList({ username, direction, initial }: { username: string; direction: "followers" | "following"; initial: Page }) {
  const utils = api.useUtils();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async (next: { cursor?: string; q: string }, replace: boolean) => {
    setLoading(true);
    try {
      const page = await utils.profiles.follows.fetch({ username, direction, cursor: next.cursor, q: next.q || undefined });
      setItems((current) => (replace ? page.items : [...current, ...page.items]));
      setCursor(page.nextCursor);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {direction === "following" && (
        <form
          role="search"
          className="mb-5 max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            void load({ q: query }, true);
          }}
        >
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter people" aria-label="Filter people" className="border-zinc-700 bg-zinc-900 text-white" />
        </form>
      )}
      {items.length === 0 ? (
        <div className="rounded border border-dashed border-zinc-800 px-6 py-16 text-center text-sm text-zinc-400">
          {direction === "followers" ? "No followers yet." : "Not following anyone yet."}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((user) => <UserCard key={user.id} user={user} />)}
        </ul>
      )}
      {cursor && (
        <div className="py-6 text-center">
          <Button type="button" variant="outline" disabled={loading} onClick={() => void load({ cursor, q: query }, false)} className="border-zinc-700 bg-transparent text-white hover:bg-zinc-800">
            {loading ? "Loading..." : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );
}
