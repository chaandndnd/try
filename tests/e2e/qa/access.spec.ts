import { expect, test } from "@playwright/test";

// QA: sign-up rules, cookie and logout behaviour, and the signed-out
// wall around every page and data API (AC-2, AC-3, AC-4).

const PASSWORD = "a-good-password";
const email = () => `qa-access-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;

const pages = ["/dashboard", "/inventory", "/inventory/new", "/rescue", "/rescue/some-recipe", "/shopping", "/eco", "/analytics", "/notifications", "/profile", "/inventory/does-not-exist"];
const getApis = ["/api/food", "/api/food/abc", "/api/notifications", "/api/shopping", "/api/shopping/suggestions", "/api/recipes", "/api/recipes/abc", "/api/eco", "/api/analytics"];

test("register rejects a short password and a duplicate email (AC-2)", async ({ request }) => {
  const e = email();
  const short = await request.post("/api/auth/register", { data: { name: "QA", email: e, password: "short" } });
  expect(short.status()).toBe(400);
  const ok = await request.post("/api/auth/register", { data: { name: "QA", email: e, password: "12345678" } });
  expect(ok.status()).toBe(201);
  const dupe = await request.post("/api/auth/register", { data: { name: "QA", email: e, password: PASSWORD } });
  expect([400, 409]).toContain(dupe.status());
  const dupeUpper = await request.post("/api/auth/register", { data: { name: "QA", email: e.toUpperCase(), password: PASSWORD } });
  expect([400, 409]).toContain(dupeUpper.status());
});

test("the session cookie is httpOnly and logout kills it on the server (AC-3)", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const e = email();
  const reg = await context.request.post("/api/auth/register", { data: { name: "QA", email: e, password: PASSWORD } });
  expect(reg.status()).toBe(201);
  const cookies = await context.cookies();
  expect(cookies.length).toBeGreaterThan(0);
  const session = cookies.find((c) => c.httpOnly);
  expect(session, "an httpOnly cookie is set").toBeTruthy();
  expect(session!.sameSite).not.toBe("None");
  expect(cookies.every((c) => c.httpOnly)).toBe(true);

  expect((await context.request.get("/api/food")).status()).toBe(200);
  const old = cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  expect((await context.request.post("/api/auth/logout")).status()).toBeLessThan(300);
  // The captured cookie is replayed by hand: the server must refuse it.
  const replay = await (await import("@playwright/test")).request.newContext({ baseURL, extraHTTPHeaders: { cookie: old } });
  expect((await replay.get("/api/food")).status()).toBe(401);
  await replay.dispose();
  await context.close();
});

test("every app page redirects a signed-out visitor to /login and every data API answers 401 (AC-4)", async ({ page, request }) => {
  for (const path of pages) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
  for (const path of getApis) {
    expect((await request.get(path)).status(), `GET ${path}`).toBe(401);
  }
  const writes: Array<[string, string]> = [
    ["POST", "/api/food"], ["POST", "/api/consumption"], ["POST", "/api/waste"], ["POST", "/api/shopping"],
    ["PATCH", "/api/profile"], ["POST", "/api/profile/password"], ["POST", "/api/notifications/read-all"],
    ["PATCH", "/api/food/abc"], ["DELETE", "/api/food/abc"], ["PATCH", "/api/notifications/abc"],
    ["PATCH", "/api/shopping/abc"], ["DELETE", "/api/shopping/abc"],
  ];
  for (const [method, path] of writes) {
    const response = await request.fetch(path, { method, data: {} });
    expect(response.status(), `${method} ${path}`).toBe(401);
  }
});

test("after logout the back button does not show private pages (break-it)", async ({ page }) => {
  const e = email();
  await page.request.post("/api/auth/register", { data: { name: "QA Back", email: e, password: PASSWORD } });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Hello/ })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/inventory");
  await expect(page).toHaveURL(/\/login/);
  await page.goBack(); // back to the login page the logout produced, or the dashboard URL
  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /Hello/ })).toHaveCount(0);
});
