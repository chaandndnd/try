import "server-only";
import type { NextRequest } from "next/server";
import { ZodError, type z } from "zod";
import { getCurrentUser, type SessionUser } from "./auth/session";
import { AppError, forbidden, invalid, unauthorized } from "./errors";
import { LIMITS } from "./constants";
import { fieldErrorsFromZod } from "./validation";

// Every API route is written with apiRoute() (signed-in users only) or
// publicApiRoute() (login and register). The wrapper does the parts that
// must never be forgotten:
//
//   1. rejects requests that come from another website (CSRF)
//   2. checks the session on the server and returns 401 if there is none
//   3. turns thrown errors into a consistent JSON shape
//
// Success:  { "data": ... }
// Failure:  { "error": { "code": "...", "message": "...", "fields": { ... } } }

type RouteArgs<P> = { req: NextRequest; params: P };
type AuthedHandler<P> = (args: RouteArgs<P> & { user: SessionUser }) => unknown | Promise<unknown>;
type PublicHandler<P> = (args: RouteArgs<P>) => unknown | Promise<unknown>;
type NextHandler<P> = (req: NextRequest, context: { params: Promise<P> }) => Promise<Response>;

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return json({ error: { code: error.code, message: error.message, fields: error.fields } }, error.status);
  }
  if (error instanceof ZodError) {
    return json(
      {
        error: {
          code: "VALIDATION",
          message: "Please check the highlighted fields.",
          fields: fieldErrorsFromZod(error),
        },
      },
      400,
    );
  }
  if (isDatabaseBusy(error)) {
    // SQLite lets one writer in at a time. Under a burst of writes a request
    // can give up waiting; nothing was saved, so it is safe to try again.
    return json({ error: { code: "BUSY", message: "The app is busy. Please try again." } }, 503);
  }
  // An unexpected bug: log it on the server, tell the browser nothing specific.
  console.error("[api] unexpected error:", error);
  return json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }, 500);
}

/** Prisma's codes for "could not get the database in time" and SQLite's own message. */
function isDatabaseBusy(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  const message = String((error as { message?: unknown }).message ?? "");
  return code === "P1008" || code === "P2028" || message.includes("database is locked");
}

/** The body types an HTML form on another website can send without asking first. */
const FORM_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];

/**
 * Writes must come from this site.
 *   - Browsers send an Origin header on writes: it must match this host.
 *   - Browsers also say "cross-site" in Sec-Fetch-Site: that is refused.
 *   - A request with no Origin (a script, a test) is let through unless it
 *     looks like a plain HTML form, which is the only kind another website
 *     can make a browser send without permission.
 */
function assertSameOrigin(req: NextRequest): void {
  if (!WRITE_METHODS.has(req.method)) return;
  if (req.headers.get("sec-fetch-site") === "cross-site") throw forbidden("Request blocked.");
  const origin = req.headers.get("origin");
  if (!origin) {
    const type = (req.headers.get("content-type") ?? "").toLowerCase();
    if (FORM_TYPES.some((formType) => type.startsWith(formType))) throw forbidden("Request blocked.");
    return;
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden("Request blocked.");
  }
  if (originHost !== req.headers.get("host")) throw forbidden("Request blocked.");
}

function wrap<P>(
  requireAuth: boolean,
  handler: AuthedHandler<P> | PublicHandler<P>,
  successStatus: number,
): NextHandler<P> {
  return async (req, context) => {
    try {
      assertSameOrigin(req);
      const params = await context.params;
      let result: unknown;
      if (requireAuth) {
        const user = await getCurrentUser();
        if (!user) throw unauthorized();
        result = await (handler as AuthedHandler<P>)({ req, params, user });
      } else {
        result = await (handler as PublicHandler<P>)({ req, params });
      }
      if (result instanceof Response) return result;
      return json({ data: result ?? null }, successStatus);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** A route that only a signed-in user may call. `user` is always present. */
export function apiRoute<P = Record<string, never>>(
  handler: AuthedHandler<P>,
  options: { status?: number } = {},
): NextHandler<P> {
  return wrap(true, handler, options.status ?? 200);
}

/** A route anyone may call (register, login). */
export function publicApiRoute<P = Record<string, never>>(
  handler: PublicHandler<P>,
  options: { status?: number } = {},
): NextHandler<P> {
  return wrap(false, handler, options.status ?? 200);
}

/** Read and validate a JSON request body. Throws a 400 with per-field messages. */
export async function readJson<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  const text = await readBodyText(req);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw invalid("The request body must be JSON.");
  }
  return schema.parse(body);
}

/**
 * Read the request body as text, but stop as soon as it is larger than any
 * real form in this app could be. Without the cap, anyone could make the
 * server read and parse a huge body on the public login route.
 */
async function readBodyText(req: NextRequest): Promise<string> {
  const tooLarge = () => new AppError(413, "TOO_LARGE", "The request is too large.");
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.bodyBytesMax) throw tooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > LIMITS.bodyBytesMax) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** Validate URL search parameters (for list filters). */
export function readQuery<T extends z.ZodType>(req: NextRequest, schema: T): z.infer<T> {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams));
}

