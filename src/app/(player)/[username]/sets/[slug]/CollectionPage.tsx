import { Heart, Repeat2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { CollectionHero } from "@/app/_components/collection/CollectionHero";
import { CollectionTracks } from "@/app/_components/collection/CollectionTracks";
import type { TrackEntry } from "@/app/_components/collection/CollectionTrackList";
import { InPlaylists } from "@/app/_components/InPlaylists";
import { OwnerCard } from "@/app/_components/OwnerCard";
import { EngagerGrid } from "@/app/_components/track-tabs/EngagerGrid";
import { TrackTabs } from "@/app/_components/track-tabs/TrackTabs";
import { OwnerVisibilityBanner, PublishedBanner } from "@/components/editor/Banners";
import { LinkedText } from "@/components/LinkedText";
import { api } from "@/trpc/server";

export type CollectionTab = "likes" | "reposts";

export interface CollectionPageParams {
  username: string;
  slug: string;
  secret?: string;
  justSaved?: { status?: string; at?: string };
  /** Sub-route: `/{artist}/sets/{slug}/{likes|reposts}`. */
  tab?: CollectionTab;
}

const COLLECTION_TABS = [{ key: "likes", label: "Likes" }, { key: "reposts", label: "Reposts" }] as const;

const load = ({ username, slug, secret }: CollectionPageParams) =>
  api.collections
    .byPermalink({ username, slug, secret })
    .catch(() => ({ status: "missing" as const }));

const TYPE_LABEL = { PLAYLIST: "Playlist", ALBUM: "Album", EP: "EP", SINGLE: "Single", COMPILATION: "Compilation" } as const;

export async function collectionMetadata(params: CollectionPageParams): Promise<Metadata> {
  const result = await load(params);
  if (result.status !== "ok") return { title: "Not found" };
  const { collection } = result;
  const tabLabel = COLLECTION_TABS.find((t) => t.key === params.tab)?.label;
  return {
    title: `${tabLabel ? `${tabLabel} · ` : ""}${collection.title} by ${collection.owner.name} | Music Stream`,
    description: collection.description?.slice(0, 150) ?? `${TYPE_LABEL[collection.type]} by ${collection.owner.name}.`,
    alternates: { canonical: `${collection.permalink.replace(/\/s-[^/]+$/, "")}${params.tab ? `/${params.tab}` : ""}` },
    robots: collection.viaSecret || collection.visibility !== "PUBLIC" || params.tab ? { index: false, follow: !collection.viaSecret && collection.visibility === "PUBLIC" } : undefined,
  };
}

/** Album / EP / single / compilation / playlist page (PRD 8.4): hero, numbered tracks, and a side panel. No comments. */
export async function CollectionPage(params: CollectionPageParams) {
  const result = await load(params);
  if (result.status === "missing") notFound();
  if (result.status === "redirect") permanentRedirect(result.to);
  const { collection } = result;
  const isPublic = collection.visibility === "PUBLIC" && !collection.viaSecret;
  if (params.tab && !isPublic) notFound();

  const entries: TrackEntry[] = collection.tracks;
  const playable = collection.tracks.flatMap((entry) => (entry.available ? [entry] : []));
  const [profile, relationship, albums, playlists, people] = await Promise.all([
    api.profiles.byUsername({ username: collection.owner.username }).catch(() => ({ status: "missing" as const })),
    api.profiles.relationship({ username: collection.owner.username }).catch(() => ({ following: false, blocked: false })),
    isPublic ? api.collections.fromOwner({ ownerId: collection.ownerId, kind: "albums", excludeId: collection.id }).catch(() => []) : Promise.resolve([]),
    isPublic ? api.collections.fromOwner({ ownerId: collection.ownerId, kind: "sets", excludeId: collection.id }).catch(() => []) : Promise.resolve([]),
    params.tab ? api.collections.engagers({ collectionId: collection.id, kind: params.tab }).catch(() => ({ items: [], nextOffset: null, hidden: false })) : Promise.resolve(null),
  ]);
  const owner = profile.status === "ok"
    ? { id: profile.profile.id, name: profile.profile.name, username: profile.profile.username, image: profile.profile.image, followersCount: profile.profile.followerCount, trackCount: profile.profile.publicTrackCount, city: profile.profile.city, followedByMe: relationship.following }
    : { id: collection.ownerId, name: collection.owner.name, username: collection.owner.username, image: null, followersCount: 0, trackCount: 0, city: null, followedByMe: false };
  const base = collection.permalink;
  const editHref = `/studio/sets/${collection.id}/edit?return=${encodeURIComponent(collection.permalink)}`;

  return (
    <div className="min-h-screen bg-zinc-950 pb-24 text-white">
      <div className="mx-auto max-w-[1240px] px-4 py-5 sm:px-6">
        {collection.isOwner && params.justSaved?.status && (
          <PublishedBanner
            kind={collection.isPlaylist ? "playlist" : "album"}
            status={params.justSaved.status}
            path={collection.permalink}
            secretToken={collection.secretToken}
            actions={[
              { label: collection.isPlaylist ? "View playlist" : "View release", href: collection.permalink },
              { label: collection.isPlaylist ? "Edit playlist" : "Edit release", href: editHref },
              { label: "Edit tracks", href: editHref },
              { label: "Upload more", href: "/upload" },
              { label: "Go to profile", href: `/${collection.owner.username}` },
            ]}
          />
        )}
        {collection.isOwner && collection.visibility !== "PUBLIC" && collection.secretToken && (
          <OwnerVisibilityBanner visibility="PRIVATE" path={collection.permalink} secretToken={collection.secretToken} />
        )}

        <CollectionHero collection={collection} tracks={playable} editHref={collection.isOwner ? editHref : undefined} />

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <main className="min-w-0 space-y-6">
            {params.tab ? (
              <div>
                <TrackTabs base={base} active={params.tab} tabs={COLLECTION_TABS} backLabel={collection.isPlaylist ? "Playlist" : "Album"} counts={{ likes: collection.likeCount, reposts: collection.repostCount }} />
                <div className="pt-6">{people ? <EngagerGrid key={params.tab} collectionId={collection.id} kind={params.tab} initial={people} /> : null}</div>
              </div>
            ) : (
              <>
                <section aria-label="Tracks">
                  <CollectionTracks collection={{ id: collection.id, title: collection.title }} entries={entries} />
                </section>
                {collection.description && <p className="px-2 text-sm leading-7 whitespace-pre-line text-zinc-300"><LinkedText text={collection.description} /></p>}
              </>
            )}
          </main>

          <aside className="space-y-3">
            <OwnerCard owner={owner} isOwner={collection.isOwner} />
            <section aria-label="Stats" className="grid grid-cols-2 gap-2 text-center">
              {([["likes", Heart, "Likes", collection.likeCount], ["reposts", Repeat2, "Reposts", collection.repostCount]] as const).map(([key, Icon, label, count]) => {
                const body = (
                  <>
                    <p className="text-xl font-bold">{count}</p>
                    <p className="mt-1 text-[10px] text-zinc-400 uppercase"><Icon className="mr-1 inline h-3 w-3" />{label}</p>
                  </>
                );
                return isPublic ? (
                  <Link key={key} href={`${base}/${key}`} aria-current={params.tab === key ? "page" : undefined} className={`rounded-lg border bg-zinc-900/70 px-2 py-4 transition hover:border-zinc-600 hover:bg-zinc-900 ${params.tab === key ? "border-orange-500/60" : "border-zinc-800"}`}>{body}</Link>
                ) : (
                  <div key={key} className="rounded-xl surface px-2 py-4">{body}</div>
                );
              })}
            </section>
            <InPlaylists title="Albums from this user" playlists={albums} seeAllHref={`/${collection.owner.username}/albums`} />
            <InPlaylists title="Playlists from this user" playlists={playlists} seeAllHref={`/${collection.owner.username}/sets`} />
            {collection.tags.length > 0 && (
              <section aria-label="Tags" className="flex flex-wrap gap-2 pt-2">
                {collection.tags.map((tag) => (
                  <Link key={tag} href={`/tags/${encodeURIComponent(tag)}`} className="rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-700"># {tag}</Link>
                ))}
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
