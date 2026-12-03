# Security review — gudfood.

Reviewer: gudfood-security. Date: 2026-12-03. Code reviewed: `483a2ed` (base `9e992f8`, all builders merged). No source was changed.

## How it was checked

1. Read all of `src/lib/`, `src/server/`, `src/app/api/`, every `page.tsx` and layout under `src/app/`, `prisma/schema.prisma`, `prisma/seed.ts`, `scripts/`, `next.config.ts`, `.gitignore`, `.env.example`, `package.json`.
2. Built the app (`npm run build`) and searched the browser bundle in `.next/static` for server-only names.
3. Started the built app on this worktree's own port (3676, `prisma/dev.db` of this worktree) and sent real requests with `curl` as three throwaway users (A, B, C), a "farmer" account and the demo account. Every "proved" line below is a request that was actually sent, with the answer that came back.
4. Looked at the database afterwards for broken invariants: 0 rows with negative stock, 0 duplicate point keys, 0 duplicate reminders, 0 point rows for waste or delete.

## Summary

Nothing lets one user read or change another user's data. Sign-in, logout and password change work as specified. The faults are about **who can reach the app**, **the sign-in limiter**, and **how easily points can be manufactured**.

| ID | Severity | Finding | Owner of the file |
| --- | --- | --- | --- |
| S-1 | **high** | The server listens on every network interface, so "local only" is not true on shared Wi-Fi | manager (`package.json`, `scripts/shot.mjs`, `playwright.config.ts`) |
| S-2 | **medium** | The sign-in limiter trusts a header the caller writes: unlimited guesses, unlimited sign-ups, and anyone can lock an account out | manager (`src/lib/api.ts`, auth routes) |
| S-3 | **medium** | Points, achievements, score and savings can be manufactured with back-dated records on a made-up item | pantry (`records.ts`), insights (`zero-waste-week.ts`); needs a manager decision |
| S-4 | low | No limit on request body size, including on the public login route | manager (`src/lib/api.ts`) |
| S-5 | low | About 30 writes at once make most of them answer 500 for five seconds (stock stays correct) | manager (`src/lib/api.ts`) |
| S-6 | low | Two sign-ups with the same email at the same moment: one gets 500 instead of 409 | manager (`src/lib/auth/service.ts`) |
| S-7 | low | A shopping quantity under 0.005 is stored as 0 | rescue (`shopping.ts`) |
| S-8 | low | The same-origin check ignores http/https and lets requests with no `Origin` through with any content type | manager (`src/lib/api.ts`) |
| S-9 | low | No security headers; `X-Powered-By: Next.js` is sent | manager (`next.config.ts`) |
| S-10 | low | The demo account can be renamed and emptied by anyone who can reach the app | insights (`api/profile/route.ts`) |
| S-11 to S-18 | note | Small hardening points and accepted trade-offs | see each |

Order to fix: S-1 first (one flag, removes remote attackers in the normal mode). S-2, S-4 and S-10 must be fixed **before `npm run share` exists**, because sharing mode deliberately undoes S-1.

---

## Findings

### S-1 (high) — The server listens on every network interface

**Where:** `package.json:6` (`dev`) and `package.json:8` (`start`); also `scripts/shot.mjs:37` and `playwright.config.ts:39`, which start servers the same way.

**How it fails:** `next dev` and `next start` listen on `0.0.0.0` unless told otherwise (`node_modules/next/dist/docs/app/api-reference/cli/next.md`, lines 73 and 126). Proved: with the app started by `npm run start`, `lsof -nP -iTCP:3676 -sTCP:LISTEN` shows `TCP *:3676 (LISTEN)`. So whenever the app is running, including during the presentation on college Wi-Fi, any device on the same network can open `http://<laptop-address>:3000`, sign in with the demo details printed on the login page, register accounts, and attack sign-in (S-2). `CLAUDE.md` says "It runs locally only"; today that is a statement about intent, not about the socket. In `dev` mode the exposed server is also the development server, which is not built to face a network.

**Fix:**
- `package.json`: `"dev": "node scripts/run.mjs next dev -H 127.0.0.1"`, `"start": "node scripts/run.mjs next start -H 127.0.0.1"`.
- `scripts/shot.mjs:37`: add `"-H", "127.0.0.1"` to the arguments. `playwright.config.ts:39`: add `-H 127.0.0.1` to `next start`.
- `npm run share` (not written yet) becomes the **only** script that passes `-H 0.0.0.0`, and it should run the built app (`next build` then `next start`), never `next dev`.
- After the change, rerun `npm run shot` and `npm run test:e2e` (they use `http://localhost:<port>`), and check `http://localhost:3000` in a browser on Windows.

### S-2 (medium) — The sign-in limiter trusts a header the caller writes

**Where:** `src/lib/api.ts:123-125` (`clientKey` reads `x-forwarded-for`); used at `src/app/api/auth/login/route.ts:11` and `src/app/api/auth/register/route.ts:10`. The store is `src/lib/rate-limit.ts:9`.

**How it fails:** there is no proxy in front of this app, so `x-forwarded-for` is whatever the caller sends. Three things follow, all proved against the running app:

1. **Unlimited password guesses.** 12 wrong logins for one email with no header: `400` ten times, then `429 429`. 15 more wrong logins, each with a different header value (`-H "x-forwarded-for: 10.9.8.N"`): `400` fifteen times, never `429`. A correct password sent with a fresh header value while the real address was locked: `200`.
2. **Unlimited sign-ups.** 13 `POST /api/auth/register` with 13 header values: `201` thirteen times (limit is 10 a minute).
3. **Anyone can lock anyone out.** 10 wrong demo passwords sent with the header forged to the victim's address (here the loopback address), then the real demo login with no header: `429`. Repeated once a minute, that keeps an account, for example the demo account during the presentation, from signing in.

Also: the `Map` in `rate-limit.ts` never removes a key, so every new header value adds an entry that stays until restart.

**Fix (in `src/lib/api.ts`, `src/lib/rate-limit.ts` and the two routes):**
- Stop reading `x-forwarded-for`; delete `clientKey`. A route handler in this setup has no trustworthy caller address.
- Login: limit per account, `login:<email>` (10 a minute), plus one cap for the whole server, `login:all` (for example 60 a minute). Register: one cap for the whole server, `register:all` (for example 20 a minute). The brief's load is one or two people, so whole-server caps cost nothing.
- In `allowAttempt`, delete a key when its list of recent attempts is empty, so the map cannot grow without end.
- Say plainly in `context/backend.md` that a per-account limit means a person on the network can still slow one account's sign-in by guessing wrongly. With S-1 fixed that person has to be at the laptop.

### S-3 (medium) — Points, achievements, score and savings can be manufactured

This does not touch another user's data: a user can only inflate their own numbers, and there is no leaderboard. It matters because the numbers are the product, and the first case pays for weeks from before the account existed.

**Where:** `src/server/pantry/records.ts:88-92` (the only date rules: not in the future, not before the purchase date); `src/server/pantry/items.ts:40` with `src/lib/validation.ts:8-10` (purchase date accepts any calendar date, no lower bound); `src/server/insights/zero-waste-week.ts:25-57` (pays every past week found in the records); `src/server/insights/events.ts:72-98` (pays per record, whatever its size).

**How it fails (proved, a brand-new account, requests sent one at a time):**

1. `POST /api/food` `{ "name":"Imaginary rice", "category":"GRAINS", "quantity":1, "unit":"kg", "purchaseDate":"2020-01-01", "expiryDate":"2035-01-01", "storageLocation":"PANTRY", "priceInr":1000000 }` → 201.
2. 24 × `POST /api/consumption` `{ "foodItemId":…, "quantity":0.01, "date":<a day> }`, three days in each of the last 8 finished weeks → 201 each.
3. `GET /api/eco` → **695 points** from 34 awards, score **100**, estimated savings **₹240,000**, achievements Waste Warrior and Zero Waste Week unlocked. (5 for the item + 24 × 10 + 8 weeks × 50 + 50 bonus.) The account was two seconds old; the 8 weeks it was paid for ended before it existed. With a purchase date of 2020 the same loop reaches about 360 weeks.

Other ways, each proved in the same session:

| | What | Result |
| --- | --- | --- |
| b | An item expiring tomorrow, eaten in 20 portions of 0.01 | 20 × 15 points (each portion is a "rescue"), First Food Rescue unlocked; 0.2 L of one item earned 300 points |
| c | Add an item, delete it, ten times | 50 points; the +5 stays after the delete, and nothing limits how many items are added |
| d | An item whose date passed 5 days ago: `PATCH` its expiry date to today, then record eating it | `activity.pointsAwarded: 15`; counted as a rescue |
| e | Price is accepted up to ₹1,000,000 per item | "money saved" read ₹440,000 from two made-up items |
| f | Waste recorded with reason Other or Excess purchase is not counted against the Rescues part of the score (`score.ts:156`) | a user who always picks Other keeps that part at 100 |

**What still holds:** waste never earns points (`pointsAwarded: 0` proved), the same thing is never paid twice (0 duplicate keys in the database), and another user's ids earn nothing.

**Fix, as options for the manager (recommended first). The dedupe-key change needs a `CONTRACT` bump of section 5.**

- **A. Bound the dates (recommended, small).** In `records.ts` `checkRequest`: also reject a date more than 7 days before today, with a `fields.date` message. In `zero-waste-week.ts`: ignore weeks whose Monday is before the week the account was created (`User.createdAt`). This closes the back-dating case (a) completely.
- **B. Pay per item per day, not per record.** Change the keys in `points.ts:27-28` to `CONSUMED:<foodItemId>:<date>` and `RESCUE:<foodItemId>:<date>`, and count Waste Warrior and First Food Rescue the same way. This closes the slicing case (b). Contract change.
- **C. Accept and say so.** Keep the rules, and add one sentence to the README and the Eco Points page: points come from the user's own records and are not checked. Reasonable for (c) to (f), which are honest-user features (editing a mistyped date, choosing a reason).

Recommendation: A now, C for the rest, B only if there is time.

### S-4 (low) — No limit on request body size

**Where:** `src/lib/api.ts:107-115` (`readJson` calls `req.json()` on whatever arrives). On login this runs before the limiter (`login/route.ts:9`).

**How it fails:** proved: a 30 MB JSON body sent to `POST /api/auth/login` with no session was read and parsed in full, then answered `400` by validation (`uploaded 31457321 bytes`). Anyone who can reach the app can make the server hold and parse large bodies in memory, repeatedly, without signing in.

**Fix:** in `readJson`, before parsing: reject when the `content-length` header is over a small limit (64 KB is far above any real form here) with `invalid("The request is too large.")`; then read with `await req.text()`, check the length again (covers a missing header), and `JSON.parse` it.

### S-5 (low) — A flood of writes makes other writes fail for a few seconds

**Where:** every route that writes; the cause is SQLite allowing one writer at a time. Nearest place for a guard: `src/lib/api.ts` (`wrap`).

**How it fails:** proved: 30 `POST /api/consumption` sent at the same moment (0.1 each against a stock of 1) → 9 × `201`, 21 × `500`. The server log shows Prisma `P1008` (socket timeout, 19 times) and `P2028` (transaction ran past 5000 ms, twice). **Integrity held:** stock ended at 0.1 with 9 records adding up to 0.9; nothing went negative and failed requests wrote nothing. Bursts of 2, 3, 5 and 8 at once all succeeded, so a double click is safe. The fault is that one signed-in client, which includes anyone using the public demo details, can make everyone's writes fail while it floods.

**Fix:** a per-user limit on writes in `wrap` for the write methods, reusing `allowAttempt` (for example `write:<userId>`, 120 a minute, answering 429). It also slows S-3. Optional: answer `P1008`/`P2028` with a 503 "The app is busy, try again" instead of the generic 500.

### S-6 (low) — Simultaneous sign-ups with one email: 500 instead of 409

**Where:** `src/lib/auth/service.ts:41-56`. The existence check (line 42) and the insert (line 48) are separate, with a 0.2 second password hash between them.

**How it fails:** proved: two `POST /api/auth/register` for the same new email at the same moment → one `201`, the other `500 INTERNAL`. No duplicate account is created (the unique index on `User.email` stops it), and the 500 body is generic.

**Fix:** in `registerUser`, catch Prisma error `P2002` from `db.user.create` and throw the same `conflict(...)` as line 44.

### S-7 (low) — Shopping quantity can be stored as 0

**Where:** `src/server/rescue/shopping.ts:66` and `:78` (`positiveQuantitySchema` with no minimum), rounded at `:159` and `:191`.

**How it fails:** proved: `POST /api/shopping` `{ "name":"Zero thing", "quantity":0.001 }` → `201` with `"quantity":0`. Pantry already guards this with a 0.01 minimum (`items.ts:31`, `records.ts:43`).

**Fix:** add `.min(0.01, { error: "Quantity must be at least 0.01" })` to both shopping schemas.

### S-8 (low) — Details of the same-origin check

**Where:** `src/lib/api.ts:52-63`.

**How it behaves (proved, `POST /api/notifications/read-all` with a valid session):** `Origin: http://evil.example` → 403; `Origin: null` → 403; `Origin: http://127.0.0.1:3676.evil.example` → 403; the site's own origin → 200. So the check does its job. Two soft spots:

1. Only the host is compared, so `Origin: https://127.0.0.1:3676` is accepted by the http site.
2. A request with **no** `Origin` header is accepted (needed for tests and `curl`), and `readJson` accepts any content type: a `text/plain` body carrying JSON created a shopping item (201). Current browsers always send `Origin` on a cross-site POST, PATCH or DELETE, and the cookie is `SameSite=Lax`, so no working attack was found. The check simply has no second line of defence of its own.

**Fix:** compare the whole origin (`new URL(origin).origin` against the request's own scheme and host). For write requests that carry a body, require `Content-Type: application/json` (a foreign site cannot send that without a preflight this app never approves). `api()` in `src/lib/api-client.ts:30` already sends it.

### S-9 (low) — No security headers

**Where:** `next.config.ts:3-23`.

**How it fails:** proved: responses carry `X-Powered-By: Next.js` and no `X-Frame-Options`, `Content-Security-Policy`, `X-Content-Type-Options` or `Referrer-Policy`. Another site could show the app inside a frame. The practical risk is small: with `SameSite=Lax` a page framed by another site has no session and shows only the login page.

**Fix:** in `next.config.ts`: `poweredByHeader: false`, and an `async headers()` entry for `/(.*)` with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`.

### S-10 (low) — The demo account can be changed by anyone who reaches the app

**Where:** `src/app/api/profile/route.ts:9-12` (no `isDemo` check); every write route accepts the demo session.

**How it fails:** the demo email and password are public by design. Proved: signed in as demo, `PATCH /api/profile` `{ "name":"Renamed by a visitor" }` → `200`. The same visitor can delete the demo items or add items with any name. Password change is correctly refused (`403`, proved). With S-1 open this is anyone on the Wi-Fi during the presentation.

**Fix:** refuse the rename for `user.isDemo` in `api/profile/route.ts`, the same way `api/profile/password/route.ts:24` does, and show the same note on the Profile page. In the README: run `npm run db:reset` before a presentation to put the demo data back. Fixing S-1 removes the remote case.

### Notes (S-11 to S-18)

- **S-11 Account enumeration on sign-up.** `POST /api/auth/register` with an existing email answers `409 "An account with this email already exists"` (`service.ts:44`). This tells a caller which emails are registered. Accepted: the app sends no email, so there is no quieter way to tell an honest user. Login does **not** leak: the message is identical for a wrong email and a wrong password, and the time is the same (0.200 to 0.202 s known, 0.200 to 0.210 s unknown, three runs each).
- **S-12 Route parameters without Zod.** `api/food/[id]/route.ts:15,22,31`, `api/notifications/[id]/route.ts:9`, `api/recipes/[slug]/route.ts:8` and the two `inventory/[id]` pages pass the raw parameter to the service. It only ever reaches a parameterised Prisma filter (a 6000-character id and `%00'"<script>` both answer a clean 404), so this is consistency, not a hole. `api/shopping/[id]/route.ts` already does `idSchema.parse(params.id)`; do the same in the others.
- **S-13 Three queries without `userId`.** `items.ts:119-120` (records looked up by `foodItemId` only), `achievements.ts:92` (update by row id), `service.ts:85` (delete by session id). Each runs after a user-filtered read of the parent row, so none is reachable with someone else's id. Adding `userId` to `items.ts:119-120` makes invariant 2 ("every query") literally true.
- **S-14 Session and password housekeeping.** Expired session rows are deleted only when that same cookie is presented again (`service.ts:84-87`), and every login adds a row; delete the user's expired rows at login. `LIMITS.passwordMax` is 72 **characters** (`constants.ts:97`) but bcrypt reads 72 **bytes**, so a long password with non-English characters is silently cut; harmless, but the comment is not exact.
- **S-15 GET requests that write.** `GET /api/notifications`, `GET /api/eco` and every page load create due reminders or pay due rewards. They touch only the caller's rows, repeat safely, and are protected by the unique indexes, so this is acceptable. No GET changes anything a user chose (`GET /api/shopping/<id>?status=PURCHASED` → 405).
- **S-16 Not-found pages answer HTTP 200.** As user B, `/inventory/<A's item id>` and `/inventory/<A's item id>/edit` return the not-found screen with status 200 (the page is streamed under `loading.tsx`). The body contains none of A's data (searched for the item name and its note: 0 matches) and is the same as for an id that does not exist. The API answers a true 404. Cosmetic.
- **S-17 `x-forwarded-proto` is trusted for the `Secure` flag** (`session.ts:22-25`). A caller who sends `x-forwarded-proto: https` gets a `Secure` cookie on their own response only. No effect on anyone else.
- **S-18 Server log.** `api.ts:47` logs the whole error object, which for Prisma errors includes absolute file paths. It goes to the server's console only; the browser always receives the generic "Something went wrong" (checked on every 500 above).

---

## The ten checks, one by one

### 1. Ownership — clean

- Every service function in `src/server/**` that takes an id filters by `userId` in the same `where` (every Prisma call in `src/` was listed and read; the three exceptions are S-13 and are not reachable).
- All 19 route files under `src/app/api/**` use `apiRoute`, except login, register and logout, which use `publicApiRoute` on purpose. No route reads a user id from the URL, query or body; extra body fields are dropped (proved: `userId`, `status`, `initialQuantity`, `id` on `POST /api/food` and `isDemo`, `email`, `id` on `PATCH /api/profile` were all ignored).
- Proved as user B against user A's ids: `GET`, `PATCH`, `DELETE /api/food/<id>`, `POST /api/consumption`, `POST /api/waste`, `PATCH /api/notifications/<id>`, `PATCH` and `DELETE /api/shopping/<id>` → **404 every time**, body `{"error":{"code":"NOT_FOUND",…}}` with nothing else. B's lists (`/api/food?search=Secret`, `/api/shopping`, `/api/notifications`) were empty; B's "mark all read" changed 0 rows and A's reminder stayed unread; A's item was unchanged afterwards. Points and achievements have no id in any request.
- AC-20 and AC-28: met on the security side.

### 2. Pages — clean

All 12 pages under `(app)/` call `requireUser()` as their first statement, and so does the `(app)` layout. Signed out, `/dashboard` and `/inventory/<id>` answer `307` to `/login`. A page cannot render another user's record from an id in the URL (see S-16 for the status code). AC-4: met (`/api/food` signed out → 401).

### 3. Sign-in — one finding (S-2), three notes (S-6, S-11, S-14)

Clean: bcrypt hashes at cost 12 (`$2b$12$`, 60 characters, checked in the database); 7 and 73 character passwords refused; session token is 32 random bytes and only its SHA-256 is stored (64 hex characters in the table); cookie is `HttpOnly; SameSite=lax; Path=/` with a 30-day expiry; logout deletes the row and a copy of the old cookie then gets 401; password change needs the current password, is limited per user (10 then 429, proved), signs out the other browser and the old cookie (both 401) and keeps the browser that made the change; the old password stops working. AC-2 and AC-3: met.

### 4. Input — one finding (S-7), one note (S-12)

Every body goes through `readJson` with a Zod schema and every query string through `readQuery` or a page schema. No `$queryRaw` or `$executeRaw` anywhere. Proved refused with 400: quantity `-1`, `0`, `0.001`, `1e400` (infinity), `100001`, `"5"`, `null`, `true`, `[1]`; price `-0.01`, `1e400`, `1000001`, `"9"`; eating `-0.5`, `0`, `0.004`, more than the stock, a date tomorrow, a date before purchase, `2026-02-30`; an unknown waste reason; an unknown category in a query. A search of `%' OR 1=1--` returned an empty list. Body size is S-4.

### 5. Output — clean

The only `dangerouslySetInnerHTML` is in `src/components/ui/chart.tsx:94` (shadcn's chart colours), fed by constants in code. Proved: an item named `<img src=x onerror=alert(1)>` with a note containing `<script>` and `<svg onload>` appears escaped on the item page, the inventory, the dashboard and the notifications page (0 raw copies). Links and image paths are built from database ids and seed data only. Error answers carry a code and a plain message; no stack, SQL or path (malformed JSON, missing body, bad enum, 500s all checked).

### 6. Cross-site requests — sound, with hardening (S-8)

Foreign and `null` origins are refused with 403 on every write method. No GET changes user-chosen state (S-15).

### 7. Integrity rules — hold; the rules themselves are loose (S-3)

Stock cannot go negative, including under 30 parallel requests (S-5). Points are never paid twice and never for waste or deletes. Reminders are never duplicated. What a user can do is feed the rules made-up records (S-3).

### 8. Secrets and data at rest — clean

No secret in the repository or its history (the only env or database file ever committed is `.env.example`). `.env`, `.env.*`, `prisma/*.db` and `tests/.tmp/` are ignored. No `.env` is required. Every module that touches the database or the session imports `server-only`; `"use client"` files import only types from `@/server/**`, plus `list-filters.ts`, which has no database code by design. The built browser bundle contains none of `passwordHash`, `tokenHash`, `bcrypt`, `PrismaClient`, `DATABASE_URL`. The demo password is in the bundle and the seed on purpose.

For close-out: `prisma/dev.db` holds password hashes and session hashes of whoever used the app. `npm run package` must leave out `prisma/*.db*`, `.next/`, `tests/.tmp/`, `test-results/`, `.env*` and `.claude/`.

### 9. Sharing mode — acceptable for a home network, with conditions

Served over plain http to a home network: sign-in is still required for every page and API (proved signed out: 307 and 401). What is exposed is the traffic itself: the password at login and the session cookie cross the Wi-Fi unencrypted (the cookie has no `Secure` flag over http, which is expected and correct, otherwise it would not work at all). On a home network the owner trusts, that is acceptable for this project. On open or college Wi-Fi it is not.

Before `npm run share` is written: fix S-2, S-4 and S-10; serve the built app, not `next dev`; make it the only script that listens beyond `127.0.0.1` (S-1).

The README should say:
- Share only on a home network you trust, never on public or college Wi-Fi.
- The link is plain http: use a password you use nowhere else.
- Anyone with the link can sign in to the demo account and create accounts.
- Stop the share (close the terminal) when you are done.

### 10. Dependencies — 4 advisories, none reachable at run time

`npm audit` reports 4 high advisories, all one chain: `prisma` (the command-line tool) → `@prisma/config` → `deepmerge-ts` < 8.0.0 (GHSA-ggr8-5vv4-36mx, stack exhaustion on recursive objects) and `effect` ≤ 3.22.0 (GHSA-7589-6fvf-x4pw, slow regular expression). `npm ls` confirms nothing else depends on them. They run only when `prisma generate` or `prisma migrate` reads its own configuration on the developer's machine, with input the developer wrote. The running app uses `@prisma/client`, whose runtime and generated client contain no import of either package (searched), and neither appears in the browser bundle. `npm audit --omit=dev` still lists them because `@prisma/client` names `prisma` as a peer dependency. The only fix is Prisma 7, already rejected for Windows reasons. Accept; it is already recorded in `context/backend.md` and `context/brief.md`. `next` 16.5.0, `react` 19.3.1, `bcryptjs`, `zod` and the rest: no advisories.

---

## Needs the main checkout

Nothing. No check here needed real credentials.

## Doc changes for files I do not own

- `CLAUDE.md` invariant "It runs locally only": true only after S-1.
- `context/backend.md`, "Sign-in": after S-2, describe the limiter as per account plus a whole-server cap, and drop "from one address". `context/contracts.md` section 2 and `.env.example` say the same about `AUTH_RATE_LIMIT`.
- `README.md`: the sharing warnings in check 9, and "run `npm run db:reset` before a presentation" (S-10).

---

## Re-check

Date: 2026-12-03. Code checked: main at `a4657f9`, merged into this branch. No source was changed.

**How:** `git merge main --no-edit` (clean), `npm install`, `npm run db:reset`. Unit tests 322 of 322 passing, browser tests 45 of 45 passing. Then the built app was started with `npm run start -- -p 3676` and the same requests as in the first review were sent again, on fresh accounts. The server log held 0 "unexpected error" lines at the end.

**Not run:** `npm run share`. Starting it was refused by this session's permission check, so `scripts/share.mjs` is checked by reading only (see "The two new scripts").

### Result for each finding

| ID | Result | Request and answer |
| --- | --- | --- |
| S-1 | **fixed** | `lsof -nP -iTCP:<port> -sTCP:LISTEN` while each one ran: `npm run dev` → `127.0.0.1:3677`; `npm run start` → `127.0.0.1:3676`; `npm run shot` → `127.0.0.1:3676`; `npm run test:e2e` → `127.0.0.1:4176`. A request to the laptop's own network address on port 3676 → connection refused. |
| S-2 | **fixed** (trade-off below) | Sign-ups: 5 made, then 13 more each with a different `x-forwarded-for` → `201` × 5, then `429` × 8 (10 a minute for the whole app; the header changes nothing). Logins: 12 wrong passwords for one account, each with a different header → `400` × 10, `429` × 2; the correct password with a new header value → `429`; another account's correct password → `200`. Whole app: 90 wrong logins for 90 different emails after 26 earlier ones → `400` × 74, then `429` × 16 (cap 100 a minute). A session that already exists keeps working (`200`). |
| S-3 | **fixed as decided** | The same 25 requests on a two-second-old account → 295 points, **0 zero-waste-week awards** (was 695 with 8 weeks paid). Still true, as accepted: the 24 back-dated records each pay +10, Waste Warrior unlocks, score 100, estimated savings ₹240,000. The README now says points, savings and score are self-reported. |
| S-4 | **fixed** | To `POST /api/auth/login`, signed out: 30 MB → `413 TOO_LARGE`, and the server stopped reading after 768 KB; 150 KB with a length header → `413`; 150 KB chunked with no length header → `413`; 90 KB → `400` (validation, as it should). 150 KB to `POST /api/food` signed in → `413`. |
| S-5 | **fixed** | 30 × `POST /api/consumption` of 0.1 at the same moment against a stock of 1 → `201` × 10, `503 BUSY "The app is busy. Please try again."` × 20, no `500`. Stock ended at 0, status `FINISHED`, 10 records adding up to 1. |
| S-6 | **fixed** | Two sign-ups with one email at the same moment → one `201`, one `409 "An account with this email already exists."` |
| S-7 | **fixed** | `POST /api/shopping` quantity `0.001` → `400` "Quantity must be at least 0.01"; `PATCH` quantity `0.004` → `400`; `0.01` → `200`. |
| S-8 | **mostly fixed** | Foreign, `null` and look-alike origins → `403`. New: `Sec-Fetch-Site: cross-site` → `403`; no `Origin` with `text/plain`, `text/plain;charset=UTF-8`, `application/x-www-form-urlencoded` or `multipart/form-data` → `403`. Two things are unchanged, see R-2. |
| S-9 | **fixed** | `/login`, `/api/food` and a static file all carry `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`; `X-Powered-By` is gone. |
| S-10 | **fixed** | Signed in as demo: `PATCH /api/profile` → `403 "The demo account's name cannot be changed"`; `POST /api/profile/password` → `403`. The Profile page still shows "Demo Household". A normal account can still rename (`200`). |
| S-12 | **fixed** | 6000-character and 65-character ids on `/api/food/[id]` (GET, DELETE), `/api/notifications/[id]`, `/api/shopping/[id]` (PATCH, DELETE) → `404`. `/api/recipes/..%2F..%2Fetc%2Fpasswd` and `/api/recipes/UPPER_case` → `404`; a real slug → `200`. The item page with a 6000-character id shows the same not-found screen as an unknown id. |
| S-13 | **fixed where it was asked** | Read in the code: `items.ts` `earliestRecordDate` now filters both record lookups by `userId`; `achievements.ts` update is `where: { id, userId }`. `auth/service.ts:93` still deletes an expired session by its row id alone; it runs only on a row just found by its token hash, so it is not reachable with someone else's id. |

Ownership was checked again because the id code changed: as user B, all eight requests against user A's item, reminder and shopping ids → `404`, and B's view of A's item page contains none of A's data.

### What remains (none of these blocks the demo)

- **R-1 The limiter can now be used against people without forging anything.** This is the trade-off chosen in S-2, and it is the right one, but it should be said out loud. Proved: 10 wrong demo passwords, then the real demo login → `429` for the rest of that minute. And once 100 logins a minute have been sent by anyone, every login → `429` (a correct password for another account answered `429`). Sign-ups stop for everyone after 10 a minute. With the app on `127.0.0.1` only the person at the laptop can do this. **During `npm run share`, anyone on the Wi-Fi can.** Nothing to change; add one line to the README's sharing section and to `context/backend.md`.
- **R-2 S-8, two leftovers** (`src/lib/api.ts`, `assertSameOrigin`). (a) Only the host is compared, so `Origin: https://127.0.0.1:3676` is accepted by the http site (`200`). (b) A write with no `Origin` **and no `Content-Type` header at all** is accepted (`201` on `POST /api/shopping`). Browsers send `Origin` on every cross-site write, so no working attack was found. To close it fully: compare `new URL(origin).origin`, and when there is no `Origin`, accept only `application/json` instead of refusing three named types.
- **R-3 The limiter's map still never drops a key** (`src/lib/rate-limit.ts:11`). It is now bounded: the whole-app cap lets at most 100 new login keys in per minute. Harmless on a laptop that is restarted; a two-line sweep would finish it.
- **R-4 S-3 as accepted.** Back-dated records, portions of 0.01, add-then-delete and editing an expired item's date all still pay as before. This is the manager's decision and the README states it.

### The two new scripts

**`scripts/package.mjs` (`npm run package`): run, clean, one note.**
- Ran it: `gudfood.zip`, 5.2 MB, 350 files, made by `git archive` from the last commit.
- Not in the zip (file list searched): any `.db` or SQLite file, `.env` (only `.env.example`), keys or `.pem`, `node_modules/`, `.next/`, `.claude/`, `context/team/` (the briefs and both review files), `tests/.tmp/`, `test-results/`.
- Contents searched after unpacking: no bcrypt hash, no private key, no session token, no API-key patterns. The only password is the public demo one.
- **Note P-1:** `context/team.md` is in the zip, and its line 6 holds the absolute path of the repo on the owner's Mac, which includes their macOS user name. Not a secret, but it is personal and of no use to the person receiving the zip. Fix: add `context/team.md export-ignore` to `.gitattributes`, or remove that line.
- Remember: the zip holds the last commit of the folder it is run in. Uncommitted work is not in it (the script says so).

**`scripts/share.mjs` (`npm run share`): read, not run.**
- By reading: it builds the app and runs `next start -H 0.0.0.0`, so it serves the built app, never the dev server. The port must be a whole number from 1024 to 65535 and is passed as an argument, not through a shell. A search of `package.json`, `scripts/`, `playwright.config.ts` and `next.config.ts` finds `0.0.0.0` only in this file. So it is the only thing that listens beyond the laptop.
- **Note P-2:** its "port already in use" check does not see a server that listens on `127.0.0.1`, which is now how `npm run dev` listens. Proved by running the same check function alone while my server held `127.0.0.1:3676`: it answered "free". So with `npm run dev` open, `npm run share` will not stop with its helpful message. What happens next (two servers on one port, or a start-up error) was not observed, because the script was not run. Fix: probe `127.0.0.1` as well as `0.0.0.0` in `portIsFree`.
- **README, section 4B:** it has the trusted-network, plain-http and "everyone still has to log in" warnings. Still missing from the list in check 9: "use a password you use nowhere else", "anyone with the link can sign in to the demo account and create an account", and R-1.
- **Needs the main checkout:** the live check. Run `npm run share`; in a second terminal `lsof -nP -iTCP:3000 -sTCP:LISTEN` should show `*:3000`; the printed link opened on a phone, signed out, should show the login page.

### Outside security, seen while checking

`.gitattributes` on main no longer has `* text=auto eol=lf` or the `binary` lines for images and fonts; they were replaced by the two `export-ignore` lines. If that was not intended, restore them above the new lines: they decide line endings on a Windows checkout.
