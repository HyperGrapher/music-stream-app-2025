"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useUser } from "@/hooks/useUser";
import { friendlyError } from "@/lib/error-messages";
import { cn } from "@/lib/utils";
import { useAuthPrompt } from "@/store/authPrompt";
import { api } from "@/trpc/react";

/** Like an album or playlist (LK-1): optimistic, rolled back on error, visitors are asked to sign in. */
export function CollectionLikeButton({ id, ownerId, isPrivate = false, initialLiked, initialCount, secret, className, variant = "pill" }: { id: string; ownerId: string; isPrivate?: boolean; initialLiked: boolean; initialCount: number; secret?: string | null; className: string; variant?: "pill" | "round" }) {
  const { user } = useUser();
  const [state, setState] = useState({ liked: initialLiked, count: initialCount });
  const mutation = api.engagement.setCollectionLike.useMutation();
  if (user?.id === ownerId) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400" title="Likes"><Heart className="h-3.5 w-3.5" /> {state.count}</span>;
  const perform = (liked: boolean) => {
    if (mutation.isPending) return;
    const before = state;
    setState({ liked, count: Math.max(0, before.count + (liked === before.liked ? 0 : liked ? 1 : -1)) });
    mutation.mutate({ collectionId: id, liked, secret: secret ?? undefined }, {
      onSuccess: (r) => setState({ liked: r.liked, count: r.likeCount }),
      onError: (error) => { setState(before); toast.error(friendlyError(error, "Could not update your like")); },
    });
  };
  return (
    <button type="button" aria-pressed={state.liked} disabled={isPrivate && !state.liked} aria-label={variant === "round" ? (state.liked ? "Unlike" : "Like") : undefined} className={cn(className, state.liked && "border-orange-500/60 text-orange-400")}
      onClick={() => (user ? perform(!state.liked) : useAuthPrompt.getState().show("Sign in to like", () => perform(true)))}>
      <Heart className={cn(variant === "pill" ? "h-3.5 w-3.5" : "h-4 w-4", state.liked && "fill-current")} />
      {variant === "pill" ? <><span className="sr-only">{state.liked ? "Unlike" : "Like"}</span>{state.count}</> : null}
    </button>
  );
}
