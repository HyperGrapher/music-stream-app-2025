"use client";

import { toast } from "sonner";

import { useUser } from "@/hooks/useUser";
import { parseAccessQuery } from "@/lib/access-client";
import { friendlyError } from "@/lib/error-messages";
import { useAuthPrompt } from "@/store/authPrompt";
import { useEngagement } from "@/store/engagement";
import { api } from "@/trpc/react";

/**
 * Like state for one track with optimistic updates: the heart flips immediately, the server's
 * answer (the authoritative count) replaces it, and a failure rolls it back.
 */
export function useTrackLike(trackId: string, initialLiked: boolean, initialCount: number, accessQuery?: string) {
  const { user } = useUser();
  // Shared across every button for this track (page, player bar, sheet); valid only while the server values it grew from are current.
  const entry = useEngagement((store) => store.tracks[trackId]);
  const state = entry?.baseLiked === initialLiked && entry.baseCount === initialCount ? { liked: entry.liked, count: entry.count } : { liked: initialLiked, count: initialCount };
  const setState = (next: { liked: boolean; count: number }) => useEngagement.getState().setTrackLike(trackId, { ...next, baseLiked: initialLiked, baseCount: initialCount });

  const utils = api.useUtils();
  const mutation = api.engagement.setTrackLike.useMutation();

  const perform = (liked: boolean) => {
    if (mutation.isPending) return;
    const before = state;
    setState({ liked, count: Math.max(0, before.count + (liked === before.liked ? 0 : liked ? 1 : -1)) });
    mutation.mutate(
      { trackId, liked, access: parseAccessQuery(accessQuery) },
      {
        onSuccess: (result) => {
          setState({ liked: result.liked, count: result.likeCount });
          void utils.library.recentLikes.invalidate(); // CACHE-04: the sidebar "Likes" box
        },
        onError: (error) => {
          setState(before);
          toast.error(friendlyError(error, "Could not update your like"));
        },
      },
    );
  };

  const toggle = () => {
    if (!user) {
      // The like the visitor clicked is retried once after they sign in (AU-2).
      useAuthPrompt.getState().show("Sign in to like tracks", () => perform(true));
      return;
    }
    perform(!state.liked);
  };

  return { liked: state.liked, count: state.count, toggle, pending: mutation.isPending };
}
