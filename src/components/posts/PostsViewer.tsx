"use client";

import { formatDistanceToNow } from "date-fns";
import { ChevronLeft, ChevronRight, Heart, ListPlus, Pause, Play, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { RepostButton } from "@/app/_components/RepostButton";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrackLike } from "@/hooks/useTrackLike";
import { useUser } from "@/hooks/useUser";
import { friendlyError } from "@/lib/error-messages";
import { cn } from "@/lib/utils";
import { useAuthPrompt } from "@/store/authPrompt";
import { useDialogs } from "@/store/dialogs";
import { usePlayerStore } from "@/store/player";
import { type PostArtist, usePostsViewer } from "@/store/posts-viewer";
import { api } from "@/trpc/react";
import { transportVariants } from "@/components/brand/TransportButton";

/** Each post plays this long, then the viewer moves on. */
const POST_MS = 15_000;
const TICK_MS = 100;

type Item = PostArtist["items"][number];

const avatarStyle = (image: string | null) => (image ? { backgroundImage: `url("${image}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined);
const COLLECTION_NOUN: Record<string, string> = { PLAYLIST: "a playlist", ALBUM: "an album", EP: "an EP", SINGLE: "a single", COMPILATION: "a compilation" };
const verbText = (item: Item) => `${item.verb} ${item.kind === "track" ? "a track" : (COLLECTION_NOUN[item.collection.type] ?? "a set")}`;

const buttonClass = "inline-flex h-9 items-center gap-1.5 rounded-full border border-zinc-700 px-4 text-sm font-semibold text-white hover:bg-zinc-800";

function ActionButton({ children, label, pressed, onClick }: { children: React.ReactNode; label: string; pressed?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className={cn(buttonClass, pressed && "border-orange-500/60 text-orange-400")}>{children}</button>;
}

function CollectionLike({ item }: { item: Extract<Item, { kind: "collection" }> }) {
  const { user } = useUser();
  const [state, setState] = useState({ liked: item.collection.likedByMe, count: item.collection.likeCount });
  const mutation = api.engagement.setCollectionLike.useMutation();
  if (user?.id === item.collection.ownerId) return null;
  const perform = (liked: boolean) => {
    if (mutation.isPending) return;
    const before = state;
    setState({ liked, count: Math.max(0, before.count + (liked ? 1 : -1)) });
    mutation.mutate({ collectionId: item.collection.id, liked }, {
      onSuccess: (r) => setState({ liked: r.liked, count: r.likeCount }),
      onError: (error) => { setState(before); toast.error(friendlyError(error, "Could not update your like")); },
    });
  };
  return (
    <ActionButton pressed={state.liked} label={state.liked ? "Unlike" : "Like"} onClick={() => (user ? perform(!state.liked) : useAuthPrompt.getState().show("Sign in to like", () => perform(true)))}>
      <Heart className={cn("h-4 w-4", state.liked && "fill-current")} />{state.count}
    </ActionButton>
  );
}

function TrackLike({ item }: { item: Extract<Item, { kind: "track" }> }) {
  const { user } = useUser();
  const like = useTrackLike(item.track.id, item.track.likedByMe, item.track.likeCount ?? 0);
  if (user?.id === item.track.creatorId) return null;
  return <ActionButton pressed={like.liked} label={like.liked ? "Unlike" : "Like"} onClick={like.toggle}><Heart className={cn("h-4 w-4", like.liked && "fill-current")} />{like.count}</ActionButton>;
}

/** Like, repost and add-to-playlist of one post (display: contents, so the buttons lay out in the parent row). */
function PostActions({ item }: { item: Item }) {
  return (
    <div className="contents">
      {item.kind === "track" ? <TrackLike item={item} /> : <CollectionLike item={item} />}
      <RepostButton
        kind={item.kind}
        id={item.kind === "track" ? item.track.id : item.collection.id}
        ownerId={item.kind === "track" ? item.track.creatorId : item.collection.ownerId}
        initialReposted={item.kind === "track" ? item.track.repostedByMe : item.collection.repostedByMe}
        initialCount={item.kind === "track" ? (item.track.repostCount ?? 0) : item.collection.repostCount}
        variant="pill"
        className={buttonClass}
      />
      {item.kind === "track" ? (
        <button type="button" onClick={() => useDialogs.getState().openAddToPlaylist(item.track)} className={buttonClass}><ListPlus className="h-4 w-4" /> Add to playlist</button>
      ) : null}
    </div>
  );
}

/**
 * Full-screen "New tracks" viewer: artists you follow on the left, their posts and reposts as a slider on the right.
 * It has its own audio element, so the global player is only paused (never replaced) and its bar is hidden meanwhile.
 */
export function PostsViewer() {
  const startId = usePostsViewer((s) => s.startId);
  const close = usePostsViewer((s) => s.close);
  // Opened from the sidebar with only an id: the viewer fetches everyone who posted in the last 7 days itself.
  const posts = api.feed.postsViewer.useQuery(undefined, { enabled: startId !== null, staleTime: 30_000, refetchOnWindowFocus: false });
  const artists = posts.data?.artists ?? [];
  useEffect(() => {
    if (startId && posts.isSuccess && artists.length === 0) close(); // nothing to show any more
  }, [artists.length, close, posts.isSuccess, startId]);
  if (!startId) return null;
  if (posts.isLoading) return <ViewerLoading onClose={close} />;
  if (artists.length === 0) return null;
  return <Viewer key={startId} artists={artists} startId={startId} />;
}

function ViewerLoading({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="New tracks from people you follow" data-posts-viewer className="fixed inset-0 z-[45] flex items-center justify-center bg-zinc-950 text-white">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 rounded-full p-2 hover:bg-zinc-800"><X className="h-6 w-6" /></button>
      <div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="mx-auto h-24 w-24 rounded-full" /><Skeleton className="mx-auto h-4 w-40" /></div>
    </div>
  );
}

function Viewer({ artists, startId }: { artists: PostArtist[]; startId: string }) {
  const router = useRouter();
  const close = usePostsViewer((s) => s.close);
  const addToPlaylistOpen = useDialogs((s) => s.addToPlaylist !== null);
  const [artistIndex, setArtistIndex] = useState(Math.max(0, artists.findIndex((a) => a.id === startId)));
  const [itemIndex, setItemIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const elapsedMs = useRef(0);
  const nextRef = useRef<() => void>(() => undefined);

  const artist = artists[artistIndex]!;
  const item = artist.items[itemIndex] ?? artist.items[0]!;

  // The global player stops while the viewer is open and stays stopped afterwards.
  useEffect(() => {
    usePlayerStore.getState().pause();
    const element = new Audio();
    audio.current = element;
    return () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
      audio.current = null;
    };
  }, []);

  const goTo = useCallback((nextArtist: number, nextItem: number) => {
    setArtistIndex(nextArtist);
    setItemIndex(nextItem);
    elapsedMs.current = 0;
    setElapsed(0);
    setPaused(false);
  }, []);

  const next = useCallback(() => {
    if (itemIndex + 1 < artist.items.length) return goTo(artistIndex, itemIndex + 1);
    if (artistIndex + 1 < artists.length) return goTo(artistIndex + 1, 0);
    close();
  }, [artist.items.length, artistIndex, artists.length, close, goTo, itemIndex]);
  const previous = useCallback(() => {
    if (itemIndex > 0) return goTo(artistIndex, itemIndex - 1);
    if (artistIndex > 0) return goTo(artistIndex - 1, Math.max(0, artists[artistIndex - 1]!.items.length - 1));
  }, [artistIndex, artists, goTo, itemIndex]);

  // Load and play the current post's track.
  const streamUrl = item.track.streamUrl;
  useEffect(() => {
    const element = audio.current;
    if (!element || !streamUrl) return;
    element.src = streamUrl;
    element.currentTime = 0;
    void element.play().catch(() => setPaused(true));
  }, [streamUrl, item.id]);

  const holdPlayback = paused || addToPlaylistOpen;
  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    if (holdPlayback) element.pause();
    else void element.play().catch(() => undefined);
  }, [holdPlayback]);

  // 15 seconds per post, counted while it actually plays.
  useEffect(() => {
    nextRef.current = next;
  }, [next]);
  useEffect(() => {
    if (holdPlayback) return;
    const timer = setInterval(() => {
      elapsedMs.current += TICK_MS;
      setElapsed(elapsedMs.current);
      if (elapsedMs.current >= POST_MS) nextRef.current();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [holdPlayback, item.id]);

  // A track that cannot play is skipped.
  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    const skip = () => next();
    element.addEventListener("error", skip);
    return () => element.removeEventListener("error", skip);
  }, [next]);

  // Keys belong to the viewer while it is open (Space would otherwise resume the global player).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]:not([data-posts-viewer])')) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const handled = { " ": () => setPaused((p) => !p), ArrowRight: next, ArrowLeft: previous, Escape: close }[event.key];
      if (!handled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      handled();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, next, previous]);

  const permalink = item.kind === "collection" ? item.collection.permalink : item.track.permalink;
  const artwork = (item.kind === "collection" ? item.collection.artworkUrl : item.track.artworkUrl) ?? null;
  const title = item.kind === "collection" ? item.collection.title : item.track.title;
  const open = () => {
    close();
    router.push(permalink);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="New tracks from people you follow" data-posts-viewer className="fixed inset-0 z-[45] flex bg-zinc-950 text-white">
      <nav aria-label="Artists" className="hidden w-64 shrink-0 flex-col overflow-y-auto border-r border-zinc-800 bg-black/40 p-3 sm:flex">
        <p className="px-2 pb-2 text-xs font-bold tracking-wider text-zinc-400 uppercase">People you follow</p>
        <ul className="space-y-1">
          {artists.map((a, index) => (
            <li key={a.id}>
              <button type="button" onClick={() => goTo(index, 0)} aria-current={index === artistIndex ? "true" : undefined} className={cn("flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-zinc-800/70", index === artistIndex && "bg-zinc-800")}>
                <span aria-hidden className={cn("h-10 w-10 shrink-0 rounded-full bg-zinc-700 ring-2", a.recent ? "ring-orange-500" : "ring-zinc-700")} style={avatarStyle(a.image)} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{a.name}</span>
                  <span className="block truncate text-xs text-zinc-400">{a.recent ? `${a.items.length} new` : "Nothing new this week"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <section className="relative flex min-w-0 flex-1 flex-col items-center overflow-y-auto px-4 py-6">
        <button type="button" onClick={close} aria-label="Close" className="absolute top-4 right-4 rounded-full p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"><X className="h-6 w-6" /></button>

        <div className="w-full max-w-[400px]">
          <div className="flex gap-1" role="group" aria-label={`Post ${itemIndex + 1} of ${artist.items.length}`}>
            {artist.items.map((post, index) => (
              <div key={post.id} className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-700">
                <div className="h-full bg-orange-500" style={{ width: index < itemIndex ? "100%" : index === itemIndex ? `${Math.min(100, (elapsed / POST_MS) * 100)}%` : "0%" }} />
              </div>
            ))}
          </div>
          <p className="mt-1 text-right text-xs text-zinc-400">{itemIndex + 1} / {artist.items.length}</p>

          <div className="mt-2 flex items-center gap-3">
            <span aria-hidden className="h-12 w-12 shrink-0 rounded-full bg-zinc-700" style={avatarStyle(artist.image)} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{artist.name}</p>
              <p className="truncate text-sm text-zinc-400">{verbText(item)} · <time dateTime={new Date(item.at).toISOString()}>{formatDistanceToNow(new Date(item.at), { addSuffix: true })}</time></p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button type="button" onClick={previous} aria-label="Previous" disabled={artistIndex === 0 && itemIndex === 0} className="rounded-full border border-zinc-700 p-2 hover:bg-zinc-800 disabled:opacity-30"><ChevronLeft className="h-6 w-6" /></button>
          <div className="group relative aspect-square w-[min(400px,calc(100vw-9rem))] overflow-hidden rounded-xl bg-zinc-800 shadow-2xl sm:w-[min(400px,calc(100vw-26rem))] sm:min-w-64">
            {artwork ? <img src={artwork} alt={title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center p-4 text-center text-zinc-500">{title}</div>}
            <button type="button" onClick={open} aria-label={`Open ${title}`} className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/40 group-hover:opacity-100 focus-visible:bg-black/40 focus-visible:opacity-100">
              <span className={transportVariants({ tone: "porcelain", size: "xl" })}><Play className="translate-x-0.5" /></span>
            </button>
          </div>
          <button type="button" onClick={next} aria-label="Next" className="rounded-full border border-zinc-700 p-2 hover:bg-zinc-800"><ChevronRight className="h-6 w-6" /></button>
        </div>

        <p className="mt-3 max-w-[400px] truncate text-center font-semibold">{title}</p>
        {item.kind === "collection" ? <p className="max-w-[400px] truncate text-center text-xs text-zinc-400">Playing: {item.track.title}</p> : null}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} data-playing={!paused || undefined} className={transportVariants({ size: "sm" })}>{paused ? <Play className="translate-x-px" /> : <Pause />}</button>
          {/* One keyed wrapper per post: its like/repost state is rebuilt for each post and the previous post's buttons go away with it. */}
          <PostActions key={item.id} item={item} />
        </div>
      </section>
    </div>
  );
}
