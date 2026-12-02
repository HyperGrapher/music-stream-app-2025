import type { PlayerTrack } from "@/types/player-track";
import { requireUser } from "../requireUser";
import { api } from "@/trpc/server";

import { ProfileList } from "../../[username]/ProfileList";
import { LikesActions } from "../LikesActions";
import { Eyebrow } from "@/components/brand/Eyebrow";

export default async function Page() {
  const user = await requireUser("/you/likes");
  const initial = await api.profiles.tabPage({ username: user.username, tab: "likes" });
  const tracks = initial.items.flatMap((item) => ("kind" in item && item.kind === "track" ? [item.track as PlayerTrack] : []));
  return (
    <>
      <div className="mb-4"><Eyebrow className="mb-2">Your library</Eyebrow><h1 className="display text-display-sm text-paper">Likes</h1></div>
      <LikesActions tracks={tracks} />
      <ProfileList username={user.username} tab="likes" initial={initial} empty="Tracks and albums you like show up here." />
    </>
  );
}
