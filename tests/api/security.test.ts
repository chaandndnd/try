import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { publicApiRoute, readJson } from "@/lib/api";
import { registerUser } from "@/lib/auth/service";
import { LIMITS } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import { allowAttempt } from "@/lib/rate-limit";

// Checks for the protections in the API wrapper (src/lib/api.ts) that came
// out of the security review: request origin, body size, sign-up races and
// the attempt limiter.

const echo = publicApiRoute(async ({ req }) => readJson(req, z.object({ name: z.string() })));
const noParams = { params: Promise.resolve({}) };

function post(headers: Record<string, string>, body: string) {
  return echo(new NextRequest("http://localhost:3000/api/echo", { method: "POST", headers, body }), noParams);
}

describe("writes must come from this site", () => {
  it("accepts a JSON request from the same origin", async () => {
    const response = await post(
      { "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000" },
      JSON.stringify({ name: "Milk" }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { name: "Milk" } });
  });

  it("refuses a request whose Origin is another site", async () => {
    const response = await post(
      { "content-type": "application/json", origin: "http://evil.example", host: "localhost:3000" },
      JSON.stringify({ name: "Milk" }),
    );
    expect(response.status).toBe(403);
  });

  it("refuses a request the browser marks as cross-site", async () => {
    const response = await post(
      { "content-type": "application/json", "sec-fetch-site": "cross-site", host: "localhost:3000" },
      JSON.stringify({ name: "Milk" }),
    );
    expect(response.status).toBe(403);
  });

  it.each(["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"])(
    "refuses an Origin-less request sent as an HTML form (%s)",
    async (type) => {
      const response = await post({ "content-type": type, host: "localhost:3000" }, JSON.stringify({ name: "Milk" }));
      expect(response.status).toBe(403);
    },
  );

  it("still accepts an Origin-less JSON request (scripts and tests)", async () => {
    const response = await post({ "content-type": "application/json", host: "localhost:3000" }, JSON.stringify({ name: "Milk" }));
    expect(response.status).toBe(200);
  });
});

describe("request size", () => {
  it("refuses a body larger than the limit without parsing it", async () => {
    const huge = JSON.stringify({ name: "x".repeat(LIMITS.bodyBytesMax + 1) });
    const response = await post({ "content-type": "application/json", host: "localhost:3000" }, huge);
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("TOO_LARGE");
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await post({ "content-type": "application/json", host: "localhost:3000" }, "not json");
    expect(response.status).toBe(400);
  });
});

describe("signing up", () => {
  it("two sign-ups with the same email at the same moment: one account, one clear refusal", async () => {
    const input = { name: "Race", email: `race-${randomUUID()}@example.com`, password: "long-enough-password" };
    const results = await Promise.allSettled([registerUser(input), registerUser(input)]);
    const refused = results.filter((result) => result.status === "rejected");
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(refused).toHaveLength(1);
    const reason = (refused[0] as PromiseRejectedResult).reason;
    expect(reason).toBeInstanceOf(AppError);
    expect(reason.status).toBe(409);
  });
});

describe("the attempt limiter", () => {
  it("allows the limit and then refuses, per key", () => {
    const key = `test:${randomUUID()}`;
    for (let attempt = 0; attempt < 3; attempt++) expect(allowAttempt(key, 3)).toBe(true);
    expect(allowAttempt(key, 3)).toBe(false);
    // Another account is not affected.
    expect(allowAttempt(`test:${randomUUID()}`, 3)).toBe(true);
  });
});
