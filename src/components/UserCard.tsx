import Link from "next/link";

import { FollowButton } from "@/components/FollowButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatCount } from "@/lib/utils";

export interface UserCardData {
  id: string;
  name: string;
  username: string;
  image: string | null;
  followerCount: number;
  trackCount: number;
  followedByMe: boolean;
  pro?: boolean;
}

/** One person in a list (following, followers, who liked or reposted): avatar, name, counts and a Follow button that shrinks to an icon once followed. */
export function UserCard({ user }: { user: UserCardData }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
      <Link href={`/${user.username}`} aria-label={user.name} className="shrink-0">
        <Avatar className="h-14 w-14">
          <AvatarImage src={user.image ?? ""} alt="" />
          <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
        </Avatar>
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5">
          <Link href={`/${user.username}`} className="truncate text-sm font-semibold hover:text-orange-400">{user.name}</Link>
          {user.pro ? <span className="shrink-0 rounded bg-orange-700 px-1.5 py-0.5 text-[10px] font-bold text-white">PRO</span> : null}
        </p>
        <p className="truncate text-xs text-zinc-400">
          {formatCount(user.followerCount)} {user.followerCount === 1 ? "follower" : "followers"} · {formatCount(user.trackCount)} {user.trackCount === 1 ? "track" : "tracks"}
        </p>
      </div>
      <FollowButton userId={user.id} initialFollowing={user.followedByMe} size="sm" compact />
    </li>
  );
}
