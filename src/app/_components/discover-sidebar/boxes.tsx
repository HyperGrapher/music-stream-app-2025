"use client";

import { Heart, MessageCircle, Play, Repeat2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FollowButton } from "@/components/FollowButton";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/hooks/useUser";
import { api } from "@/trpc/react";
import type { PlayerTrack } from "@/types/player-track";

function Box({ title, action, children, label }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; label: string }) {
  return (
    <section aria-label={label} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold tracking-wider text-zinc-300 uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const actionClass = "shrink-0 whitespace-nowrap text-xs font-semibold text-zinc-400 hover:text-white";

function Artwork({ src, size, className = "" }: { src?: string | null; size: number; className?: string }) {
  return src ? <img src={src} alt="" width={size} height={size} loading="lazy" className={`shrink-0 rounded object-cover ${className}`} style={{ width: size, height: size }} /> : <div aria-hidden style={{ width: size, height: size }} className={`shrink-0 rounded bg-zinc-800 ${className}`} />;
}

const count = (n: number | undefined) => new Intl.NumberFormat("en", { notation: "compact" }).format(n ?? 0);

/** NEW TRACKS: what the people you follow posted or reposted. Artwork and artist only for now (no links yet). */
export function NewTracksBox() {
  const feed = api.feed.list.useQuery({ tab: "all", limit: 12 }, { staleTime: 60_000 });
  const items = feed.data?.items ?? [];
  if (feed.isSuccess && items.length === 0) return null;
  return (
    <Box label="New tracks" title="New tracks">
      {feed.isLoading ? (
        <div className="flex gap-3" role="status" aria-label="Loading">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-16 shrink-0 rounded" />)}</div>
      ) : (
        <ul className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
          {items.map((item) => {
            const art = item.track?.artworkUrl ?? item.collection?.artworkUrl;
            const title = item.track?.title ?? item.collection?.title ?? "";
            return (
              <li key={item.id} className="w-16 shrink-0" title={title}>
                <Artwork src={art} size={64} />
                <p className="mt-1 truncate text-[11px] text-zinc-300">{item.actors[0]?.name}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Box>
  );
}

function TrackRow({ track }: { track: PlayerTrack & { permalink?: string } }) {
  const user = track.user as { name: string; username: string } | undefined;
  const base = user ? `/${user.username}` : "#";
  const stat = "inline-flex items-center gap-1 hover:text-white";
  return (
    <li className="flex gap-3">
      <Artwork src={track.artworkUrl} size={64} />
      <div className="min-w-0 flex-1">
        <Link href={base} className="block truncate text-xs text-zinc-400 hover:text-white">{user?.name ?? track.artistName}</Link>
        <Link href={track.permalink ?? base} className="block truncate text-sm font-semibold hover:text-orange-400">{track.title}</Link>
        <p className="mt-1 flex items-center gap-3 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1" title="Plays"><Play className="h-3 w-3" aria-hidden />{count(track.playCount)}<span className="sr-only"> plays</span></span>
          <Link href={`${base}/likes`} className={stat} title="Likes"><Heart className="h-3 w-3" aria-hidden />{count(track.likeCount)}<span className="sr-only"> likes</span></Link>
          <Link href={`${base}/reposts`} className={stat} title="Reposts"><Repeat2 className="h-3 w-3" aria-hidden />{count(track.repostCount)}<span className="sr-only"> reposts</span></Link>
          <Link href={track.permalink ?? base} className={stat} title="Comments"><MessageCircle className="h-3 w-3" aria-hidden />{count(track.commentCount)}<span className="sr-only"> comments</span></Link>
        </p>
      </div>
    </li>
  );
}

function RowSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-3"><Skeleton className="h-16 w-16 shrink-0 rounded" /><div className="flex-1 space-y-2 pt-1"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>
      ))}
    </div>
  );
}

export function LikesBox() {
  const likes = api.library.recentLikes.useQuery({ limit: 3 }, { staleTime: 60_000 });
  return (
    <Box label="Likes" title={`${likes.data?.total ?? ""} Likes`.trim()} action={<Link href="/you/likes" className={actionClass}>View all</Link>}>
      {likes.isLoading ? <RowSkeleton /> : (likes.data?.items.length ?? 0) === 0 ? <p className="text-sm text-zinc-400">Tracks you like show up here.</p> : <ul className="space-y-3">{likes.data?.items.map((t) => <TrackRow key={t.id} track={t} />)}</ul>}
    </Box>
  );
}

export function HistoryBox() {
  const history = api.library.history.useQuery({ limit: 3 }, { staleTime: 60_000 });
  return (
    <Box label="Listening history" title="Listening history" action={<Link href="/you/history" className={actionClass}>View all</Link>}>
      {history.isLoading ? <RowSkeleton /> : (history.data?.length ?? 0) === 0 ? <p className="text-sm text-zinc-400">Tracks you play show up here.</p> : <ul className="space-y-3">{history.data?.map((h) => <TrackRow key={h.track.id} track={h.track} />)}</ul>}
    </Box>
  );
}

const avatarStyle = (image: string | null) => (image ? { backgroundImage: `url("${image}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined);

/** ARTISTS YOU SHOULD FOLLOW: three at a time; "Refresh list" asks for three others. */
export function SuggestedArtistsBox() {
  const { user } = useUser();
  const [seen, setSeen] = useState<string[]>([]);
  const [round, setRound] = useState(0);
  const suggestions = api.profiles.suggestions.useQuery({ limit: 3, exclude: seen }, { staleTime: Infinity, placeholderData: (previous) => previous, enabled: !!user });
  const items = suggestions.data ?? [];
  const refresh = () => {
    setSeen((current) => [...current, ...items.map((i) => i.id)].slice(-45));
    setRound((r) => r + 1);
  };
  if (suggestions.isSuccess && items.length === 0 && round === 0) return null;
  return (
    <Box label="Artists you should follow" title="Artists you should follow" action={<button type="button" onClick={refresh} disabled={suggestions.isFetching} aria-label="Refresh list" title="Refresh list" className="shrink-0 rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${suggestions.isFetching ? "animate-spin" : ""}`} aria-hidden /></button>}>
      {suggestions.isLoading ? (
        <div role="status" aria-label="Loading" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-10 w-10 rounded-full" /><Skeleton className="h-4 flex-1" /></div>)}</div>
      ) : items.length === 0 ? (
        <p className="text-sm text-zinc-400">No more suggestions right now.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((artist) => (
            <li key={artist.id} className="flex items-center gap-3">
              <Link href={`/${artist.username}`} aria-label={artist.name} className="h-10 w-10 shrink-0 rounded-full bg-zinc-800" style={avatarStyle(artist.image)} />
              <div className="min-w-0 flex-1">
                <Link href={`/${artist.username}`} className="block truncate text-sm font-semibold hover:text-orange-400">{artist.name}</Link>
                <p className="flex gap-3 text-[11px] text-zinc-400">
                  <Link href={`/${artist.username}/followers`} className="hover:text-white">{count(artist.followerCount)} followers</Link>
                  <Link href={`/${artist.username}/tracks`} className="hover:text-white">{count(artist.trackCount)} tracks</Link>
                </p>
              </div>
              <FollowButton userId={artist.id} initialFollowing={false} size="sm" />
            </li>
          ))}
        </ul>
      )}
    </Box>
  );
}
