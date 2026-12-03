// Browser-side helper for calling the app's own API.
//
//   const item = await api<FoodItemDto>("/api/food", { method: "POST", body: values });
//
// On failure it throws ApiClientError, which carries the per-field messages
// the server sent so a form can show each one next to its input.

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function api<T = unknown>(path: string, options: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError("Could not reach the app. Is it still running?", 0, "NETWORK");
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = payload?.error;
    if (response.status === 401 && typeof window !== "undefined") {
      // The session ended. A full page load (not a client-side route change)
      // is deliberate: it drops every piece of the signed-in screen at once.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
    throw new ApiClientError(
      error?.message ?? "Something went wrong. Please try again.",
      response.status,
      error?.code ?? "UNKNOWN",
      error?.fields ?? {},
    );
  }
  return payload?.data as T;
}

/** The message to show in a toast for any thrown value. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
