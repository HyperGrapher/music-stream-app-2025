import { MapPin } from "lucide-react";
import Link from "next/link";

import { FollowButton } from "@/components/FollowButton";
import { MessageButton } from "@/components/MessageButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface Owner {
  id: string;
  name: string;
  username: string;
  image: string | null;
  followersCount: number;
  trackCount: number;
  city: string | null;
  followedByMe: boolean;
}

/** The creator box of the side panel (track and playlist/album pages): avatar, counts, Follow and Message. */
export function OwnerCard({ owner, isOwner }: { owner: Owner; isOwner: boolean }) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-4">
        <Avatar className="h-16 w-16">
          <AvatarImage src={owner.image ?? ""} alt={owner.name} />
          <AvatarFallback>{owner.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <Link href={`/${owner.username}`} className="truncate text-lg font-bold hover:text-orange-500">{owner.name}</Link>
          <p className="mt-1 text-xs text-zinc-400">{owner.followersCount} followers · {owner.trackCount} tracks</p>
          {owner.city && <p className="mt-1 flex items-center gap-1 text-xs text-zinc-400"><MapPin className="h-3 w-3" /> {owner.city}</p>}
        </div>
      </div>
      {!isOwner && (
        <div className="mt-5 grid grid-cols-2 gap-2">
          <FollowButton userId={owner.id} initialFollowing={owner.followedByMe} className="w-full" />
          <MessageButton username={owner.username} className="w-full" />
        </div>
      )}
    </section>
  );
}
