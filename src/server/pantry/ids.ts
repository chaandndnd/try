import { notFound } from "@/lib/errors";
import { idSchema } from "@/lib/validation";

// Record ids that arrive in a URL: /inventory/[id], /api/food/[id],
// /api/notifications/[id].
//
// The id is checked with the shared idSchema before it reaches a service.
// An id that cannot be a real one (empty, or far too long) gets the SAME
// answer as an id that does not exist: "not found". Answering "invalid"
// instead would tell a stranger something about what ids look like, and it
// would make two different answers for what is, to the user, one situation.

/** The id if it could be a real one, otherwise null. For pages. */
export function readId(raw: unknown): string | null {
  const result = idSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/** The id if it could be a real one, otherwise a 404 "not found" error. For API routes. */
export function requireId(raw: unknown, what: string): string {
  const id = readId(raw);
  if (id === null) throw notFound(what);
  return id;
}
