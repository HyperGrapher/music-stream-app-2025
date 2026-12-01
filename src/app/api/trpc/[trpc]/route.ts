import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { type NextRequest } from "next/server";

import { appRouter } from "@/server/api/root";
import { createTRPCContext } from "@/server/api/trpc";

/**
 * This wraps the `createTRPCContext` helper and provides the required context for the tRPC API when
 * handling a HTTP request (e.g. when you make requests from Client Components).
 */
const createContext = async (req: NextRequest) => {
  return createTRPCContext({
    headers: req.headers,
  });
};

const handler = (req: NextRequest) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => createContext(req),
    // SEC-01: failures are always logged (Vercel logs), never with input bodies. Internal errors carry the cause.
    onError: ({ path, error, ctx }) => {
      const where = path ?? "<no-path>";
      if (error.code === "INTERNAL_SERVER_ERROR") {
        console.error(`[trpc] ${where} INTERNAL_SERVER_ERROR`, { userId: ctx?.session?.user.id ?? null, cause: error.cause ?? error });
      } else {
        console.warn(`[trpc] ${where} ${error.code}${ctx?.session?.user.id ? ` user=${ctx.session.user.id}` : ""}`);
      }
    },
  });

export { handler as GET, handler as POST };
