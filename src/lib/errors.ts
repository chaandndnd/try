// One error type for everything the app wants to tell the user about.
//
// Service functions (src/server/**) throw AppError; the API wrapper in
// src/lib/api.ts turns it into a JSON response with the right status code.
// Anything that is NOT an AppError is treated as a bug and reported to the
// user only as "Something went wrong".

export type FieldErrors = Record<string, string>;

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: FieldErrors,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/** 400: the request itself is wrong. `fields` maps a form field to its message. */
export function invalid(message: string, fields?: FieldErrors): AppError {
  return new AppError(400, "VALIDATION", message, fields);
}

/** 401: not signed in. */
export function unauthorized(message = "Please log in to continue."): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}

/** 403: signed in, but not allowed. */
export function forbidden(message = "You are not allowed to do that."): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

/**
 * 404: also used when a record exists but belongs to another user, so that
 * nobody can learn which IDs exist by guessing.
 */
export function notFound(what = "Record"): AppError {
  return new AppError(404, "NOT_FOUND", `${what} not found.`);
}

/** 409: clashes with what is already stored (for example a duplicate email). */
export function conflict(message: string, fields?: FieldErrors): AppError {
  return new AppError(409, "CONFLICT", message, fields);
}

/** 429: too many attempts. */
export function tooManyRequests(message = "Too many attempts. Please wait a minute and try again."): AppError {
  return new AppError(429, "RATE_LIMITED", message);
}
