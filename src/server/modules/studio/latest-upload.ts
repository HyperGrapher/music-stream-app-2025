import { TRPCError } from "@trpc/server";

import type { PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { getEntitlements, type Plan } from "@/server/modules/plans/entitlements";
import { likedByMeSelect, toTrackDto, trackDtoSelect } from "@/server/modules/tracks/dto";
import { effectiveVisibility } from "@/server/modules/visibility";

import { getSpotlight, setSpotlight } from "./index";

interface Viewer { id: string; plan: Plan }

/**
 * The creator's newest track for the "Your latest upload" panel on /discover: any visibility except removed by
 * moderation, with owner-visible stats, its state and whether it is pinned to the profile spotlight. `null` when
 * the user has never uploaded.
 */
export async function latestUpload(db: PrismaClient, user: Viewer, now = clockNow()) {
  const row = await db.track.findFirst({
    where: { creatorId: user.id, moderationState: { not: "REMOVED" } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { ...trackDtoSelect, ...likedByMeSelect(user.id), secretToken: true, publishAt: true },
  });
  if (!row) return null;
  const { secretToken, publishAt, ...dtoRow } = row;
  const visibility = effectiveVisibility({ visibility: row.visibility, publishAt }, now);
  const state = visibility === "PUBLIC" ? ("public" as const) : row.visibility === "SCHEDULED" ? ("scheduled" as const) : ("private" as const);
  // A hidden track's media URLs carry the secret, so the owner can play it from here like from its secret link.
  const track = toTrackDto(dtoRow, { viewerId: user.id, access: state === "public" ? undefined : { secret: secretToken } });
  const pins = await db.spotlightItem.findMany({ where: { userId: user.id }, select: { trackId: true } });
  return {
    track,
    state,
    publishAt: state === "scheduled" ? publishAt : null,
    pinned: pins.some((p) => p.trackId === track.id),
    spotlight: { used: pins.length, limit: getEntitlements(user).spotlightItems },
  };
}

/** Puts one of your public tracks first in the profile spotlight; refuses (with a reason) when the spotlight is full. */
export async function pinTrack(db: PrismaClient, user: Viewer, trackId: string) {
  const { items, limit } = await getSpotlight(db, user);
  if (items.some((i) => i.kind === "track" && i.id === trackId)) return { pinned: true };
  if (items.length >= limit) {
    throw new TRPCError({ code: "BAD_REQUEST", message: limit === 1 ? "Your spotlight already holds a pick. Unpin it first." : `Your spotlight is full (${limit} of ${limit}). Unpin something first.` });
  }
  await setSpotlight(db, user, [{ kind: "track", id: trackId }, ...items.map(({ kind, id }) => ({ kind, id }))]);
  return { pinned: true };
}

/** Removes a track from your profile spotlight, keeping the order of the rest. */
export async function unpinTrack(db: PrismaClient, user: Viewer, trackId: string) {
  const { items } = await getSpotlight(db, user);
  const rest = items.filter((i) => !(i.kind === "track" && i.id === trackId));
  if (rest.length !== items.length) await setSpotlight(db, user, rest.map(({ kind, id }) => ({ kind, id })));
  return { pinned: false };
}
