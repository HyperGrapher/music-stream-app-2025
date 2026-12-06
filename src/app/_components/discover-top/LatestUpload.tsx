"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { ArrowUpRight, BarChart3, Clock, Globe2, Heart, Lock, MessageSquare, Pencil, Pin, PinOff, Play, Repeat2, Share2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { PlayPad } from "@/components/brand/PlayPad";
import { TrackMenu } from "@/components/player/TrackMenu";
import { ARTWORK_SIZES } from "@/lib/artwork";
import { cn, formatCount } from "@/lib/utils";
import { useDialogs } from "@/store/dialogs";
import { api, type RouterOutputs } from "@/trpc/react";

type Latest = NonNullable<RouterOutputs["studio"]["latestUpload"]>;

const STATE = {
  public: { icon: Globe2, label: "Public" },
  private: { icon: Lock, label: "Private" },
  scheduled: { icon: Clock, label: "Scheduled" },
} as const;

/**
 * "Your latest upload" on /discover (docs/styling-prd.md 3.9): the creator's newest track with its counters and
 * the owner's quick actions (Share, Pin to profile, Edit and the usual track menu). Hidden when nothing was uploaded.
 */
export function LatestUpload({ latest }: { latest: Latest }) {
  const { track, state } = latest;
  const router = useRouter();
  const [pinned, setPinned] = useState(latest.pinned);
  const pin = api.studio.pinTrack.useMutation();
  const unpin = api.studio.unpinTrack.useMutation();
  const busy = pin.isPending || unpin.isPending;
  const status = STATE[state];
  const uploaded = track.createdAt ? formatDistanceToNowStrict(new Date(track.createdAt), { addSuffix: true }) : null;
  const queue = [track];

  const togglePin = () => {
    if (state !== "public") {
      toast.info("Only public tracks can be pinned to your profile.");
      return;
    }
    const mutation = pinned ? unpin : pin;
    mutation.mutate(
      { trackId: track.id },
      {
        onSuccess: (result) => {
          setPinned(result.pinned);
          toast.success(result.pinned ? "Pinned to your profile" : "Unpinned from your profile");
        },
        onError: (error) => toast.error(error.message, { action: { label: "Manage", onClick: () => router.push("/studio/spotlight") } }),
      },
    );
  };

  const share = () =>
    useDialogs.getState().openShare({
      kind: "track",
      id: track.id,
      title: track.title,
      path: track.permalink,
      isPrivate: track.isPrivate,
      embeddable: track.embeddable,
      secret: new URLSearchParams(track.accessQuery).get("s"),
    });

  const stats = [
    { label: "Plays", value: track.playCount ?? 0, icon: Play },
    { label: "Likes", value: track.likeCount ?? 0, icon: Heart },
    { label: "Reposts", value: track.repostCount ?? 0, icon: Repeat2 },
    { label: "Comments", value: track.commentCount ?? 0, icon: MessageSquare },
  ];

  return (
    <section aria-labelledby="latest-upload">
      <div className="mb-4 flex items-end justify-between gap-3">
        <h2 id="latest-upload" className="text-xl font-semibold tracking-tight text-paper">Your latest upload</h2>
        <Link href="/studio/tracks" className="inline-flex items-center gap-1 text-sm font-semibold text-paper-mute hover:text-paper">
          All your tracks <ArrowUpRight className="size-4" />
        </Link>
      </div>

      <div className="surface relative isolate overflow-hidden rounded-card p-4 sm:p-5">
        {/* The artwork, blurred, lights the panel in its own colours. */}
        <div aria-hidden className="absolute inset-0 -z-10">
          {track.artworkUrl ? <img src={track.artworkUrl} alt="" className="size-full scale-125 object-cover opacity-30 blur-3xl saturate-150" /> : null}
          <div className="absolute inset-0 bg-gradient-to-r from-ink-900/30 via-ink-900/75 to-ink-900" />
        </div>

        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-6">
          <div className="relative sm:row-span-2">
            <img
              src={track.artworkUrl ?? "/placeholder-track.jpg"}
              srcSet={track.artworkSrcSet ?? undefined}
              sizes={ARTWORK_SIZES.card}
              alt={`${track.title} artwork`}
              className="aspect-square w-full rounded-xl object-cover shadow-card ring-1 ring-line-strong"
            />
            <PlayPad track={track} queue={queue} context={{ name: "Your latest upload", source: "HOME" }} tone="porcelain" size="sm" className="absolute right-1.5 bottom-1.5 sm:right-2 sm:bottom-2 sm:size-11 sm:[&_svg]:size-4" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={cn("eyebrow inline-flex items-center gap-1.5 rounded-full px-2 py-1 ring-1", state === "public" ? "text-paper-dim ring-line-strong" : "bg-ink-950/60 text-paper ring-line-strong")}>
                <status.icon className="size-3" aria-hidden />
                {status.label}
                {latest.publishAt ? <span className="text-paper-mute">· {new Date(latest.publishAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span> : null}
              </span>
              {uploaded ? <span className="text-xs text-paper-mute">Uploaded {uploaded}</span> : null}
            </div>
            <Link href={track.permalink} className="mt-2 block truncate text-lg font-semibold text-paper hover:text-ember-400 sm:text-2xl">
              {track.title}
            </Link>
            <p className="truncate text-sm text-paper-dim">{track.artistName ?? track.user?.name}</p>
          </div>

          <div className="col-span-2 min-w-0 space-y-4 sm:col-span-1 sm:col-start-2">
            <dl className="surface-sunken grid grid-cols-4 divide-x divide-line rounded-xl ring-1 ring-line">
              {stats.map(({ label, value, icon: Icon }) => (
                <div key={label} className="flex min-w-0 flex-col gap-1 px-3 py-2.5 sm:px-4">
                  <dt className="eyebrow flex items-center gap-1.5 text-paper-mute">
                    <Icon className="size-3 flex-none" aria-hidden />
                    <span className="sr-only truncate sm:not-sr-only">{label}</span>
                  </dt>
                  <dd className="font-mono text-lg text-paper tabular-nums sm:text-xl">{formatCount(value)}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={share} className="chip gap-1.5">
                <Share2 className="size-3.5" aria-hidden /> Share
              </button>
              <button
                type="button"
                onClick={togglePin}
                disabled={busy}
                aria-pressed={pinned}
                aria-disabled={state !== "public" || undefined}
                title={state !== "public" ? "Only public tracks can be pinned" : undefined}
                className={cn("chip gap-1.5", state !== "public" && "opacity-60")}
              >
                {pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
                <span>{pinned ? "Pinned" : "Pin"}<span className="hidden sm:inline">{" to profile"}</span></span>
              </button>
              <Link href={`/studio/tracks/${track.id}/edit`} className="chip gap-1.5">
                <Pencil className="size-3.5" aria-hidden /> Edit
              </Link>
              <TrackMenu track={track} className="chip w-8 px-0" />
              <Link href="/studio/insights" className="ml-auto hidden items-center gap-1.5 text-sm font-semibold text-paper-dim hover:text-paper sm:inline-flex">
                <BarChart3 className="size-4" aria-hidden /> Insights
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
