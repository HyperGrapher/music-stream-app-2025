/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1).
 * 2. You want to create a new middleware or type of procedure (see Part 3).
 *
 * TL;DR - This is where all the tRPC server stuff is created and plugged in. The pieces you will
 * need to use are documented accordingly near the end.
 */
import { ensureAdminRole } from "@/server/modules/accounts/admin-role";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { flattenError, ZodError } from "zod";

import { auth } from "@/lib/auth";
import { AppCause, appError } from "@/server/errors";
import { db } from "@/server/db";

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 *
 * This helper generates the "internals" for a tRPC context. The API handler and RSC clients each
 * wrap this and provides the required context.
 *
 * @see https://trpc.io/docs/server/context
 */
export const createTRPCContext = async (opts: { headers: Headers }) => {
  const start = performance.now();
  const session = await auth.api.getSession({
    headers: opts.headers,
  });
  if (process.env.NODE_ENV === "development") {
    console.log(`🔋 [createTRPCContext] Session took ${(performance.now() - start).toFixed(2)}ms to fetch`);
  }

  return {
    db,
    session,
    ...opts,
  };
};

/**
 * 2. INITIALIZATION
 *
 * This is where the tRPC API is initialized, connecting the context and transformer. We also parse
 * ZodErrors so that you get typesafety on the frontend if your procedure fails due to validation
 * errors on the backend.
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      // SEC-01: Prisma, pg and R2 exceptions must not reach the browser (schema details); they are logged by the route.
      message: error.code === "INTERNAL_SERVER_ERROR" && process.env.NODE_ENV === "production" ? "Internal error" : shape.message,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? flattenError(error.cause) : null,
        // App-level code (PLAN_REQUIRED, RATE_LIMITED, ...) for the one UI message mapping.
        appCode: error.cause instanceof AppCause ? error.cause.appCode : null,
        retryAfterSeconds:
          error.cause instanceof AppCause ? (error.cause.extra.retryAfterSeconds ?? null) : null,
      },
    };
  },
});

/**
 * Create a server-side caller.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Middleware for timing procedure execution and adding an artificial delay in development.
 *
 * You can remove this if you don't like it, but it can help catch unwanted waterfalls by simulating
 * network latency that would occur in production but not in local development.
 */
const timingMiddleware = t.middleware(async ({ next, path, ctx }) => {
  const start = performance.now();

  if (t._config.isDev && false) {
    // artificial delay in dev
    const waitMs = Math.floor(Math.random() * 400) + 100;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  const result = await next({
    ctx: {
      // Ensure session is correctly passed down
      session: ctx.session,
    },
  });

  if (process.env.NODE_ENV === "development") {
    console.log(`🚩 [TRPC] ${path} took ${(performance.now() - start).toFixed(2)}ms to execute`);
  }

  return result;
});

/** Reusable middleware that enforces users are logged in before running the procedure. */
const enforceUserIsAuthed = t.middleware(async ({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  // The session cookie is cached for minutes: a suspended or deleted account must stop working at once.
  const account = await ctx.db.user.findUnique({ where: { id: ctx.session.user.id }, select: { status: true } });
  if (account?.status !== "ACTIVE") throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({
    ctx: {
      // infers the `session` as non-nullable
      session: { ...ctx.session, user: ctx.session.user },
    },
  });
});

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece you use to build new queries and mutations on your tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
export const publicProcedure = t.procedure.use(timingMiddleware);

/**
 * Optional procedure
 *
 * Like the public procedure, but ensures that the session object is available in the context,
 * even if it's null (for unauthenticated users). Useful for procedures that behave differently
 * depending on the user's authentication status. Includes timing middleware.
 */
export const optionalProcedure = t.procedure.use(timingMiddleware);

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use this. It verifies
 * the session is valid and guarantees `ctx.session.user` is not null.
 *
 * @see https://trpc.io/docs/procedures
 */
export const protectedProcedure = t.procedure
  .use(timingMiddleware)
  .use(enforceUserIsAuthed);

/** Signed in with an active account; adds `ctx.account` = { id, plan } read fresh from the database. */
export const accountProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const user = await ctx.db.user.findUnique({ where: { id: ctx.session.user.id }, select: { status: true, plan: true, emailVerified: true } });
  if (user?.status !== "ACTIVE") throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { account: { id: ctx.session.user.id, plan: user.plan, emailVerified: user.emailVerified } } });
});

/** Admins only (role read from the database, so a revoked admin loses access at once). Unknown to everyone else: NOT_FOUND. */
export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const user = await ctx.db.user.findUnique({ where: { id: ctx.session.user.id }, select: { status: true } });
  const role = user?.status === "ACTIVE" ? await ensureAdminRole(ctx.db, ctx.session.user.id) : "USER";
  if (role !== "ADMIN") throw new TRPCError({ code: "NOT_FOUND" });
  return next({ ctx: { adminId: ctx.session.user.id } });
});

/**
 * Actions that need a verified email (PRD AU-4: upload, comment, repost, message). Reads the
 * database, not the cached session, so verifying in another tab takes effect immediately.
 */
export const verifiedProcedure = accountProcedure.use(({ ctx, next }) => {
  if (!ctx.account.emailVerified) {
    throw appError("FORBIDDEN", "EMAIL_NOT_VERIFIED", "Verify your email to do that");
  }
  return next();
});
