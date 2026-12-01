import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { FEED_TABS, listFeed, newFeedCount } from "@/server/modules/feed";
import { listPostArtists, viewerPosts } from "@/server/modules/feed/posts";

const tab = z.enum(Object.keys(FEED_TABS) as [keyof typeof FEED_TABS, ...(keyof typeof FEED_TABS)[]]);

export const feedRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({ tab: tab.default("all"), cursor: z.object({ createdAt: z.date(), id: z.string().uuid() }).optional(), limit: z.number().int().min(1).max(40).default(20) }))
    .query(({ input, ctx }) => listFeed(ctx.db, ctx.session.user.id, input)),

  /** Sidebar "New tracks" slider: followed artists who posted or reposted (avatar and name only), 10 per page. */
  postArtists: protectedProcedure
    .input(z.object({ cursor: z.number().int().min(0).max(1000).default(0) }))
    .query(({ input, ctx }) => listPostArtists(ctx.db, ctx.session.user.id, { offset: input.cursor })),

  /** The full-screen viewer: everyone who posted in the last 7 days with their posts, plus the clicked artist. */
  postsViewer: protectedProcedure
    .input(z.object({ startId: z.string().max(64).optional() }))
    .query(({ input, ctx }) => viewerPosts(ctx.db, ctx.session.user.id, input)),

  /** Items newer than `since`, polled every 60 s while the page is visible. */
  newCount: protectedProcedure
    .input(z.object({ since: z.date() }))
    .query(({ input, ctx }) => newFeedCount(ctx.db, ctx.session.user.id, input.since)),
});
