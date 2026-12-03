# Backend — gudfood.

The server side as it is today. Updated in the same session as any major change.

## Shape

One Next.js 16 app. There is no separate backend process: server components read the database directly, and the browser writes through route handlers under `src/app/api/`. Data is one SQLite file (`prisma/dev.db`) accessed through Prisma 6.

```
browser ── page request ──> page.tsx (server component) ──> src/server/<domain>/*  ──> Prisma ──> SQLite
browser ── fetch /api/* ──> route.ts  = apiRoute(handler) ──> src/server/<domain>/*  ──> Prisma ──> SQLite
```

## Module map

| Path | What it is |
| --- | --- |
| `prisma/schema.prisma` | 13 models. User-owned rows carry an indexed `userId`. Enum-like columns are strings (SQLite has no enums). |
| `prisma/migrations/` | `20261203111514_init`. Applied by `npm run setup` with `prisma migrate deploy`. |
| `prisma/seed.ts` | Upserts achievements and recipes from `prisma/data/*.ts`; creates the demo account once. Uses the app's own `db` and services, which are `server-only`, so it is started with `tsx --conditions=react-server` (in `scripts/setup.mjs` and `tests/helpers/e2e-setup.ts`). |
| `prisma/demo-history.ts` | The demo account's eight weeks of history, replayed day by day through `createItem`, `recordConsumption`, `recordWaste`, `addShoppingItem` and `updateShoppingItem`, so its points, achievements, savings and score are what those actions really earn. The only direct writes are timestamps: rows written while replaying a day are stamped with that day. Dates count back from today. |
| `scripts/share.mjs` | `npm run share`: builds, serves on `0.0.0.0`, prints the same-Wi-Fi link (home-network addresses only). Plain http, sign-in still required. While sharing, anyone on the Wi-Fi can hold an account out of sign-in (10 wrong passwords a minute) or exhaust the app-wide caps; the README says so. The port check probes `127.0.0.1` and `0.0.0.0`, because `npm run dev` listens on `127.0.0.1` only. |
| `scripts/package.mjs` | `npm run package`: `git archive` of the last commit into `gudfood.zip` (prefix `gudfood/`); `.gitattributes` leaves out `.claude`, `context/team/briefs` and `context/team.md` (they hold a local path); the two review reports in `context/team/reviews/` are included. |
| `scripts/run.mjs`, `lib.mjs`, `env.mjs` | Start `next`, `prisma`, `tsx` through Node with default env vars. Cross-platform; no `.env`. |
| `scripts/setup.mjs` | `npm run setup` / `db:reset`: Node check, generate, migrate, seed. |
| `scripts/shot.mjs`, `port.mjs` | Signed-in screenshots; a port derived from the folder path. |
| `src/lib/env.ts` | Zod-validated env with defaults. Sets `DATABASE_URL` for Prisma. |
| `src/lib/db.ts` | The single `PrismaClient`. |
| `src/lib/constants.ts` | Categories, storage locations, units, waste reasons, notification types, limits. |
| `src/lib/dates.ts` | Calendar-day helpers (`todayIso`, `daysUntil`, `addDays`, `startOfWeek`, formatting). |
| `src/lib/freshness.ts` | The freshness rule and its labels and disclaimer. |
| `src/lib/format.ts` | `formatInr`, `formatAmount`, `round2`. |
| `src/lib/validation.ts` | Shared Zod pieces and `fieldErrorsFromZod`. |
| `src/lib/errors.ts` | `AppError` and `invalid / unauthorized / forbidden / notFound / conflict / tooManyRequests`. |
| `src/lib/api.ts` | `apiRoute`, `publicApiRoute`, `readJson`, `readQuery`: session check, same-origin check, error shaping. |
| `src/lib/api-client.ts` | Browser `api()` helper and `ApiClientError` (carries per-field messages). |
| `src/lib/rate-limit.ts` | In-memory attempt limiter for login and register. |
| `src/lib/auth/password.ts` | bcryptjs hash and verify (cost 12; 4 in tests). |
| `src/lib/auth/service.ts` | Accounts and sessions against the database: register, login check, session create/find/delete, rename, change password. No cookies, so fully testable. |
| `src/lib/auth/session.ts` | The cookie layer: `startSession`, `endSession`, `getCurrentUser` (React `cache`), `requireUser`. |
| `src/server/shared/inventory.ts` | `InventoryItem`, `toInventoryItem`, `getActiveItems`, `unitPrice`. |
| `src/server/pantry/items.ts` | Writes. `foodItemInputSchema`, `foodItemUpdateSchema` (quantity optional), `createItem` → `{ item, activity }`, `updateItem`, `deleteItem` (soft: sets `deletedAt`, removes unread reminders). Quantity and price are rounded to 2 places; quantity under 0.01 is rejected. On edit, quantity is locked once the item has eaten/wasted records, the purchase date cannot move past the earliest record, and a new expiry date clears the item's reminders so the next sync writes the right one. |
| `src/server/pantry/records.ts` | "I ate this" and "I wasted this": `recordConsumption`, `recordWaste` → `{ item, recordId, activity }`. Steps: (1) a read outside the transaction gives clear messages (404, future date, date before purchase, "Only X left", already finished); (2) inside `db.$transaction` the first statement is one `updateMany` that checks `quantity >= n` and decrements, so two requests can never take stock below zero; (3) the row is re-read and rounded, and below 0.005 it becomes quantity 0, `FINISHED`, `finishedAt`, with unread reminders removed; (4) the record is created (`daysLeft`, `beforeExpiry`, `rescued` = eaten with 0 to 2 days left, `estimatedValueInr` = quantity × unit price); (5) `recordActivity(tx, …)`. The write comes first because on SQLite two read-then-write transactions can block each other. Records cannot be undone or deleted. |
| `src/server/pantry/reminder-rules.ts` | Pure: `reminderStage(daysLeft)` (<0 EXPIRED, 0 D0, 1 D1, 2–3 D3, 4–7 D7, else none) and `reminderFor(name, daysLeft, expiryDate)` → `{ type, title, message }`. Titles are "<name>: expiring within a week / within 3 days / tomorrow / today" and "<name>: past its expiry date"; messages never use "it", so plural names read correctly, and never make a safety claim (a test enforces both). |
| `src/server/pantry/notifications.ts` | `syncNotifications(userId, today?)`, real: reads ACTIVE, not-deleted items expiring within 7 days, skips a stage that already has a row, creates the rest one at a time and treats the unique-index error as "already there". One reminder for the stage the item is in now, no back-fill. Also `listNotifications` (unread first, then newest), `markNotificationRead`, `markAllNotificationsRead`, `getUnreadCount` (ignores deleted items). Sync runs in the app shell, the Notifications page, `GET /api/notifications`, and after `POST /api/food` and `PATCH /api/food/[id]`. `queries.ts` has `getRecentNotifications(userId, limit)`. |
| `src/server/pantry/ids.ts` | `readId(raw)` → string or null and `requireId(raw, what)` → string or 404, both through `idSchema`. Used by `/api/food/[id]`, `/api/notifications/[id]` and the two `inventory/[id]` pages: an id that could not be a real one answers 404, the same as an unknown id. |
| `src/server/pantry/list-filters.ts` | No database code and no `server-only`, so the browser imports it too: `ITEM_SORTS`, `itemListQuerySchema` (strict, API), `itemListPageQuerySchema` (forgiving, page), `inventoryHref`, `hasActiveFilters`. |
| `src/server/pantry/queries.ts` | Also `findItemDetail` (returns null, for pages) and `countByFreshness`. |
| `src/server/pantry/queries.ts` (cont.) | Reads. `listItems(userId, filters?, today?)` (search, category, freshness, status ACTIVE or FINISHED, sort by expiry both ways; freshness is filtered in memory because it is never stored) and `getItemDetail(userId, id, today?)` → `{ item, history, canEditQuantity, finishedAt }` with eaten and wasted records merged newest first. |
| `src/server/pantry/notifications.ts` | `syncNotifications` (stub), `getUnreadCount`. |
| `src/server/rescue/matcher.ts` | Pure recipe matcher (no database, no clock): whole-word keyword match ignoring a trailing s/es; only ACTIVE, non-expired items with stock; optional staples never count as missing; `score = matchPercent + 25 per Urgent item + 10 per Use Soon item`; sorted by score, then fewer missing, then shorter cooking time. |
| `src/server/rescue/filters.ts` | The diet and time URL schema shared by the Rescue page (lenient parse) and the recipes API (strict parse). |
| `src/server/rescue/shopping.ts` | The only writer of `ShoppingItem`. `listShopping` → `{ pending, purchased }`, `addShoppingItem` (409 `ALREADY_ON_LIST` for a pending same name; 409 `ALREADY_IN_STOCK` with the matches in the message and in `fields.items` as JSON text unless `confirm: true`; `inStockWhenAdded` is set by the server from the real stock match), `updateShoppingItem` (calls `recordActivity` only on PENDING→PURCHASED, in the same transaction), `deleteShoppingItem`. Name match for the warning: every word of the shorter name is a whole word of the longer one. |
| `src/server/rescue/suggestions.ts` | `getSuggestions`: low stock (25% or less of the initial quantity) and items finished in the last 14 days; anything already pending or back in stock is left out; one suggestion per name. |
| `src/server/rescue/recommend.ts` | Loads recipes and the user's items and calls the matcher. `getRecommendations(userId, filters?, today?)`, `listRecipes(userId, filters?)`, `getRecipeBySlug(userId, slug, today?)` (unknown slug is 404). Recipes are shared reference data written only by the seed (`prisma/data/recipes.ts`, 16 recipes). |
| `src/server/insights/events.ts` | Seam `recordActivity(tx, event)`, real. ITEM_ADDED +5; CONSUMED +10 if eaten on or before expiry, +5 more if rescued (0 to 2 days left); WASTED and SHOPPING_PURCHASED pay 0. Then `syncRewards`. `pointsAwarded` is everything paid by that call (event + any due zero-waste week + achievement bonuses). Ids are filtered by `userId`, so another user's id pays nothing. |
| `src/server/insights/points.ts` | `POINTS`, `dedupeKeys`, `awardPoints` (looks for the `(userId, dedupeKey)` row before inserting; the unique index is the final guard), `getPointsTotal`, `getPointsSummary`. |
| `src/server/insights/zero-waste-week.ts` | A finished Mon–Sun week with at least 3 consumption records and no waste, whose Monday is on or after the day the account was created, pays +50 once (`ZERO_WASTE_WEEK:<mondayIso>`). No timer: checked on every event and on page load. |
| `src/server/insights/achievements.ts` | Progress is recounted from records every time, never incremented. `unlockedAt` is set once and the bonus paid once (`ACHIEVEMENT:<code>`). Rewards are never taken back. `getAchievements(userId)` returns the five rows. |
| `src/server/insights/records.ts` | The one reader of `ConsumptionRecord` / `WasteRecord` for insights: `loadEaten`, `loadWasted` with `share = quantity / item.initialQuantity`. Records of deleted items are included. |
| `src/server/insights/score.ts` | Food Rescue Score, last 30 days (today and the 29 days before). Pure `computeRescueScore` + `getRescueScore`. Eaten in time (50) = E / (E + W) in shares; Rescues (30) = rescued records / (rescued + waste records marked Expired or Spoiled); Waste trend (20) = `clamp(50 + 50 × (before − now) / before)`, where nothing wasted before gives 100 if nothing is wasted now, else 0. A part with nothing to measure is left out and the rest scale up; no part measurable = `null` ("not enough activity yet"). |
| `src/server/insights/savings.ts` | `getMoneySaved` → `{ totalInr, thisMonthInr, records, monthly[6] }`: sum of `estimatedValueInr` where `beforeExpiry`, by month of `consumedOn`. |
| `src/server/insights/stats.ts` | `getDashboardStats`: the 7 dashboard numbers; items come from `getActiveItems`. |
| `src/server/insights/activity.ts` | `getRecentActivity(userId, limit=8)`: one line per thing the user did, with the points it earned on the same line. |
| `src/server/insights/charts.ts`, `periods.ts` | One pure function per series. `getAnalytics` (7 charts) and `getDashboardCharts` (expiry timeline, eaten vs wasted); each chart is `{ data, hasData }`. Weekly amounts are in items' worth (shares); most-wasted categories is all time in rupees. |
| `src/server/insights/reminders.ts` | `getUnreadReminders(userId, limit=4)` for the dashboard preview (reads `Notification` directly). |
| `src/server/insights/profile.ts` | `getAccountFacts(userId)`: read only, never selects the password hash. |
| `src/server/insights/rewards.ts` | `syncRewards(tx, userId, today?)` (pay due weeks, recount, unlock) and `refreshRewards(userId, today?)` for page loads (opens a transaction only if something is due). |

## Sign-in

- Register and login are `POST /api/auth/register|login`; logout is `POST /api/auth/logout`.
- The password is hashed with bcrypt and never stored or logged.
- A session is a random 32-byte token in an httpOnly, SameSite=Lax cookie (`gudfood_session`). The database stores only the token's SHA-256 hash, with an expiry (30 days by default). Logout deletes the row, so the old cookie stops working.
- The cookie is marked `Secure` only when the request arrived over https, so it also works on `http://localhost` and on a home network.
- Login answers the same message for a wrong email and a wrong password, and compares against a dummy hash when the email is unknown.
- Writes are rejected if the `Origin` header is another site.

## API today

| Method and path | Auth | Body | Returns |
| --- | --- | --- | --- |
| `POST /api/auth/register` | public | `{ name, email, password }` | 201 `{ user }` + cookie |
| `POST /api/auth/login` | public | `{ email, password }` | 200 `{ user }` + cookie |
| `POST /api/auth/logout` | public | none | 200 `{ ok }`, cookie cleared |
| `GET /api/food` | session | query `search`, `category`, `freshness`, `status`, `sort` (unknown values are 400) | `{ items: InventoryItem[] }` |
| `POST /api/food` | session | `foodItemInputSchema` | 201 `{ item, activity }` |
| `GET /api/food/[id]` | session | none | `{ item, history, canEditQuantity, finishedAt }` |
| `PATCH /api/food/[id]` | session | `foodItemUpdateSchema` | `{ item }` |
| `DELETE /api/food/[id]` | session | none | `{ id }` (soft delete) |
| `POST /api/consumption` | session | `{ foodItemId, quantity, date }` | 201 `{ item, recordId, activity }`; 400 with `fields.quantity` / `fields.date`; 404 |
| `POST /api/waste` | session | `{ foodItemId, quantity, date, reason, note? }` | 201 `{ item, recordId, activity }`; 400; 404 |
| `GET /api/notifications` | session | none | `{ notifications, unreadCount }` (syncs first) |
| `PATCH /api/notifications/[id]` | session | none | `{ id, readAt }`; 404 if not the caller's |
| `POST /api/notifications/read-all` | session | none | `{ updated }` |
| `GET /api/eco` | session | none | `{ points, achievements, score, moneySaved }` (runs `refreshRewards` first) |
| `GET /api/analytics` | session | none | the 7 charts, each `{ data, hasData }` |
| `PATCH /api/profile` | session | `{ name }` | `{ user }`; 400 `fields.name` |
| `POST /api/profile/password` | session | `{ currentPassword, newPassword }` | `{ changed: true }`; 400 per field; 429 after `AUTH_RATE_LIMIT` attempts a minute per user. Signs out every other session and keeps this one. The demo account gets 403 (checked first): its password cannot be changed. `PATCH /api/profile` answers 403 for the demo account too: its name cannot be changed. |
| (all routes) | | | 403 for a write from another site (Origin mismatch, `Sec-Fetch-Site: cross-site`, or an Origin-less HTML-form content type); 413 for a body over 100 KB (`LIMITS.bodyBytesMax`, read with a cap in `readJson`); 503 `BUSY` when Prisma could not get the database in time. Every response carries `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` (`next.config.ts`). |
| `GET /api/recipes` | session | query `diet` (ALL, VEG, NON_VEG), `time` (any, 15, 30, 45); bad values are 400 | `{ recommendations, recipes }` |
| `GET /api/recipes/[slug]` | session | none | `RecipeDetail`; unknown slug is 404 |
| `GET /api/shopping` | session | none | `{ pending, purchased }` |
| `POST /api/shopping` | session | `{ name, quantity=1, unit="pcs", category?, source?, note?, confirm? }` | 201 `{ item }`; 409 `ALREADY_ON_LIST` or `ALREADY_IN_STOCK` |
| `PATCH /api/shopping/[id]` | session | `{ quantity?, unit?, note?, status? }` (at least one) | `{ item, activity }` |
| `DELETE /api/shopping/[id]` | session | none | `null` |
| `GET /api/shopping/suggestions` | session | none | `{ suggestions }` (`reason` is `LOW_STOCK` or `RECENTLY_FINISHED`) |

The planned routes and their owners are in `context/contracts.md` section 7.

## Tests

- `npm run test` (Vitest): `tests/unit/` (dates, freshness), `tests/api/` (auth, inventory) and any `src/**/*.test.ts`. A fresh SQLite database is built from the migrations for each run (`tests/helpers/global-setup.ts`). Test files run one after another because they share that file; each test creates its own users.
- `npm run test:e2e` (Playwright): builds the app, starts it on its own port with its own database (`tests/.tmp/e2e.db`, migrated and seeded), runs `tests/e2e/*.spec.ts`.

## How it runs and is shared

Local only. `npm run setup` then `npm run dev`. No deployment, no `deploy.ps1`, no cloud. Planned for close-out: `npm run share` (same-Wi-Fi link) and `npm run package` (zip).

## Decisions

- **Prisma 6.19, not 7:** Prisma 7 needs a native SQLite driver that can require a compiler on Windows.
- **Own session code instead of an auth library:** about 150 lines, pure JavaScript, explainable, and logout is real.
- **`cacheComponents: false`:** nothing here is cacheable across users; the request-time model is simpler.
- **No `.env`:** defaults in code, so setup is one command and nothing secret exists to leak. Sessions are random tokens, so there is no signing secret at all.
- **Known:** `npm audit` flags 4 advisories inside Prisma 6's CLI config loader (dev tool only, not in the running app).
