import { TRPCError } from "@trpc/server";

/** ERR-01: only "not found" and "not yours" mean a 404 page; any other failure (database down) must reach the error boundary. */
export function missingOrRethrow(error: unknown): null {
  if (error instanceof TRPCError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) return null;
  throw error;
}
