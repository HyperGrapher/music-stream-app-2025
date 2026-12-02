"use client";

import { Check, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useUser } from "@/hooks/useUser";
import { friendlyError } from "@/lib/error-messages";
import { cn } from "@/lib/utils";
import { useAuthPrompt } from "@/store/authPrompt";
import { api } from "@/trpc/react";

interface FollowButtonProps {
  userId: string;
  initialFollowing: boolean;
  size?: "sm" | "default";
  /** Cards: once you follow, show only a check icon (the text takes too much room). Not following still says "Follow". */
  compact?: boolean;
  className?: string;
  /** Called with the target's new follower count after the server answered. */
  onChange?: (following: boolean, followerCount: number) => void;
}

/** Follow / Following toggle with optimistic update and rollback (FO-1). Hidden on your own profile. */
export function FollowButton({ userId, initialFollowing, size = "default", compact = false, className, onChange }: FollowButtonProps) {
  const { user } = useUser();
  const [following, setFollowing] = useState(initialFollowing);
  const mutation = api.engagement.setFollow.useMutation();

  // Follow fresh server data without an effect (supported "adjust state while rendering" pattern).
  const [seen, setSeen] = useState(initialFollowing);
  if (seen !== initialFollowing) {
    setSeen(initialFollowing);
    setFollowing(initialFollowing);
  }

  if (user?.id === userId) return null;

  const perform = (follow: boolean) => {
    if (mutation.isPending) return;
    const before = following;
    setFollowing(follow);
    mutation.mutate(
      { userId, follow },
      {
        onSuccess: (result) => {
          setFollowing(result.following);
          onChange?.(result.following, result.followerCount);
        },
        onError: (error) => {
          setFollowing(before);
          toast.error(friendlyError(error, "Could not update your follows"));
        },
      },
    );
  };

  return (
    <Button
      type="button"
      size={size}
      aria-pressed={following}
      aria-label={compact && following ? "Following" : undefined}
      title={compact && following ? "Following (click to unfollow)" : undefined}
      variant={following ? "outline" : "default"}
      onClick={() => {
        if (!user) {
          useAuthPrompt.getState().show("Sign in to follow creators", () => perform(true));
          return;
        }
        perform(!following);
      }}
      className={cn(following ? "border-zinc-600 bg-transparent text-white hover:bg-zinc-800" : "bg-[linear-gradient(180deg,#fffaf1,#e6dccb)] text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_0_0_1px_rgb(0_0_0/0.4),0_2px_0_#6d6356] hover:brightness-105", compact && following && "w-9 px-0", className)}
    >
      {following ? (
        compact ? (
          <Check className="h-4 w-4" />
        ) : (
          <>
            <Check className="h-4 w-4" /> Following
          </>
        )
      ) : (
        <>
          <UserPlus className="h-4 w-4" /> Follow
        </>
      )}
    </Button>
  );
}
