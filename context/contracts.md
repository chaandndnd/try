# Contracts — gudfood.

Version: 1

Only the manager edits this file. Every change bumps the version and is logged in `context/team.md`. A dev who needs a change asks for it with a `CONTRACT` report and keeps building against the current version until told otherwise.

## 1. Ports

| Session or service | Port |
| --- | --- |
| Main checkout, `npm run dev` | 3000 |
| `npm run shot` (starts and stops its own dev server) | chosen from the folder path, 3300–3699 |
| `npm run test:e2e` (builds and starts its own server) | chosen from the folder path, 3800–4199 |

Nobody picks a port. Each working copy gets its own from `scripts/port.mjs`, so three worktrees never collide. Do not start `npm run dev` in the background: `npm run shot` and `npm run test:e2e` start and stop their own servers.

## 2. Environment variables

Names only. No `.env` file is needed and no session reads or creates one. Defaults live in `src/lib/env.ts` and `scripts/env.mjs`.

| Name | Used by | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | Prisma | SQLite file. Default `file:./dev.db` (next to `prisma/schema.prisma`). Tests set their own. |
| `SESSION_TTL_DAYS` | `src/lib/auth/service.ts` | Days a sign-in lasts. Default 30. |
| `AUTH_RATE_LIMIT` | `src/lib/rate-limit.ts` | Attempts per minute: per account for login and password change, whole app for sign-up (and 10× for all logins together). The caller's address is never used. Default 10; the browser tests set 1000. |
| `E2E_PORT` | `playwright.config.ts` | Optional override of the browser-test port. |

## 3. Rules every session builds to

1. **Layers.** `page.tsx` (server component) → reads through functions in `src/server/<domain>/`. Browser writes → `fetch` to `/api/**` via `api()` in `src/lib/api-client.ts` → route handler → function in `src/server/<domain>/`. All database logic lives in `src/server/**`; route handlers and pages stay thin.
2. **Every service function takes `userId` first** and filters by it. A record that exists but belongs to someone else is `notFound()`, never `forbidden()`.
3. **Every route handler is `apiRoute(...)`** from `src/lib/api.ts` (it checks the session and same-origin, and shapes errors). Bodies are read with `readJson(req, zodSchema)`, query strings with `readQuery`. Never read `userId` from the request.
4. **Every page under `(app)/` starts with `const user = await requireUser()`** from `src/lib/auth/session.ts`.
5. **Errors:** throw `invalid() / notFound() / conflict()` from `src/lib/errors.ts`. Validation messages are per field: `invalid("…", { quantity: "…" })`.
6. **Response shapes:** success `{ "data": … }`; failure `{ "error": { "code", "message", "fields"? } }`. Status: 200 read/update, 201 create, 400 validation, 401 signed out, 403 not allowed (demo account's password or name change; a write from another site), 413 body over 100 KB, 503 `BUSY` when the database could not be reached in time (safe to retry), 404 not found or not yours, 409 conflict, 429 too many sign-in attempts.
7. **Dates** cross every boundary as `YYYY-MM-DD` strings and are stored as UTC midnight (`isoToDate` / `dateToIso` in `src/lib/dates.ts`). "Today" is `todayIso()`. Never use `new Date()` arithmetic for day counts. Every function that depends on today takes `today?: string` as its last parameter so tests can fix the date.
8. **Enum-like values** come from `src/lib/constants.ts` and are validated with `z.enum(...)`.
9. **Money and quantities** are rounded with `round2()` before storing; shown with `formatInr()` / `formatAmount()` from `src/lib/format.ts`.
10. **After a successful write the client calls `router.refresh()`** so server-rendered numbers (including the unread badge in the shell) update.
11. **Multi-step writes use `db.$transaction(async (tx) => …)`.**
12. **Schema.** Only the manager changes `prisma/schema.prisma` or adds a migration. Need a column? Send `CONTRACT`.
13. **Packages.** Only the manager changes `package.json`. Need a package or another shadcn component? Send `CONTRACT`.
14. **Tests** sit next to the code they test: `src/server/<domain>/*.test.ts` (Vitest, real SQLite test database). Helpers are in `tests/helpers/factories.ts`, imported as `@tests/helpers/factories`: `createTestUser`, `createTestItem`, `createTestConsumption`, `createTestWaste`. Each dev also owns one browser spec, `tests/e2e/<role>.spec.ts`.
15. **Wording.** Never say or imply food is safe to eat. Use `<SafetyNote />` wherever freshness labels are listed. Savings and scores are always labelled "estimated".
16. **Code style.** Small functions, a comment block at the top of each file saying what it is for, plain names. The owner must be able to explain every file in a viva.

## 4. Who writes which table

Any domain may **read** any table (always filtered by `userId`). **Writes** go only through the owner's functions.

| Table | Owner |
| --- | --- |
| `User`, `Session` | manager (`src/lib/auth/service.ts`) |
| `FoodItem`, `ConsumptionRecord`, `WasteRecord`, `Notification` | pantry |
| `ShoppingItem`, `Recipe`, `RecipeIngredient`, `RecipeStep` | rescue (recipe rows are written only by the seed) |
| `EcoPointsTransaction`, `UserAchievement`, `Achievement` | insights (the catalogue is written only by the seed) |

Insights needs to change a user's name and password for the Profile page: call `updateUserName` and `changePassword` in `src/lib/auth/service.ts`, then `startSession(user.id)` after a password change (it signs every browser out).

## 5. Data models

`prisma/schema.prisma` is the contract; read its comments. Field rules that code must follow:

**FoodItem**
- `quantity` is what is left; `initialQuantity` is what was bought and never changes after creation unless the user edits the quantity of an item with no records.
- Price of one unit = `unitPrice(item)` in `src/server/shared/inventory.ts` (`priceInr / initialQuantity`).
- When `quantity` reaches 0 (treat anything below 0.005 as 0): `status = "FINISHED"`, `finishedAt = now`, `quantity = 0`. The row and its records stay.
- Delete = set `deletedAt`. Deleted items disappear from every list, but their records still count in analytics, savings and points.
- The read shape for every screen is `InventoryItem` from `toInventoryItem()` (same file).

**ConsumptionRecord** (pantry writes, insights reads)
- `quantity` > 0 and ≤ the item's remaining quantity.
- `consumedOn`: not in the future, not before the item's purchase date.
- `daysLeft = daysBetween(consumedOn, expiryDate)`; `beforeExpiry = daysLeft >= 0`; `rescued = daysLeft >= 0 && daysLeft <= 2`.
- `estimatedValueInr = round2(quantity × unitPrice(item))`, fixed when the record is written.

**WasteRecord** (pantry writes, insights reads)
- Same quantity and date rules. `reason` is one of `WASTE_REASONS`. `estimatedValueInr` worked out the same way.

**Notification** (pantry)
- One per item per stage, enforced by `@@unique([foodItemId, type])`. Stage from days left: below 0 → `EXPIRED`; 0 → `D0`; 1 → `D1`; 2 or 3 → `D3`; 4 to 7 → `D7`; more than 7 → none.
- Only the stage an item is in **now** is created; earlier stages are not back-filled.
- Only for `ACTIVE`, not-deleted items. When an item's expiry date is edited, delete that item's notifications and sync again. When an item is finished or deleted, delete its unread notifications.

**EcoPointsTransaction** (insights)
- `dedupeKey` values: `ITEM_ADDED:<foodItemId>`, `CONSUMED:<consumptionRecordId>`, `RESCUE:<consumptionRecordId>`, `ZERO_WASTE_WEEK:<mondayIso>`, `ACHIEVEMENT:<code>`. The unique index `(userId, dedupeKey)` is what makes a second award impossible.
- Points: +5 item added; +10 consumption record with `beforeExpiry`; +5 more if `rescued`; +50 zero-waste week (a finished Monday-to-Sunday week with at least 3 consumption records and no waste record); achievement bonus = `Achievement.bonusPoints`. Waste records and deletes earn nothing.

## 6. Seams

Each seam is a function with a fixed signature. The file already exists with a working stub; the owner replaces the body and must not change the signature or the exported types without a `CONTRACT`.

| Seam | File | Owner | Called by | Stub does |
| --- | --- | --- | --- | --- |
| `recordActivity(tx, event): Promise<ActivityResult>` | `src/server/insights/events.ts` | insights | pantry (item added, consumed, wasted), rescue (shopping item purchased) | awards nothing |
| `syncNotifications(userId, today?): Promise<number>` | `src/server/pantry/notifications.ts` | pantry | manager's app shell on every page load; pantry after item writes | creates nothing |
| `getUnreadCount(userId): Promise<number>` | same file | pantry | manager's app shell | real |
| `getRecommendations(userId, filters?): Promise<RecipeRecommendation[]>` | `src/server/rescue/recommend.ts` | rescue | insights (dashboard), rescue (Rescue page) | returns `[]` |
| `getActiveItems(userId, today?): Promise<InventoryItem[]>` | `src/server/shared/inventory.ts` | manager | everyone | real |

Rules for `recordActivity`:
- Call it **inside the same transaction**, after the row it refers to has been created, passing the transaction client.
- Events: `ITEM_ADDED` after a food item is created; `CONSUMED` after a consumption record; `WASTED` after a waste record; `SHOPPING_PURCHASED` when a shopping item goes from `PENDING` to `PURCHASED` (not when it is un-marked).
- Return the `ActivityResult` to the browser as `activity` in the API response; the UI shows it with `toastActivity()` from `src/components/shared/activity-toast.ts`.
- It must be safe to call twice with the same event (the dedupe key absorbs the repeat).

Other reads the dashboard needs from pantry (pantry exports these from `src/server/pantry/queries.ts`; until they are merged insights reads the tables directly with the same filters):
- `getRecentNotifications(userId, limit): Promise<NotificationDto[]>`, newest first, each with `id, type, title, message, readAt, createdAt, foodItemId, foodItemName`.

## 7. API

Paths are fixed here; request and response bodies are designed by the owner, following section 3, and listed in `context/backend.md` when merged.

| Method and path | Owner | Purpose |
| --- | --- | --- |
| `POST /api/auth/register`, `/login`, `/logout` | manager | done |
| `GET, POST /api/food` | pantry | list (search, category, freshness, sort), create |
| `GET, PATCH, DELETE /api/food/[id]` | pantry | detail with history, edit, soft-delete |
| `POST /api/consumption` | pantry | record eating `{ foodItemId, quantity, date }` |
| `POST /api/waste` | pantry | record waste `{ foodItemId, quantity, date, reason, note? }` |
| `GET /api/notifications`, `PATCH /api/notifications/[id]`, `POST /api/notifications/read-all` | pantry | list, mark one read, mark all read |
| `GET /api/recipes`, `GET /api/recipes/[slug]` | rescue | recommendations with filters, one recipe |
| `GET, POST /api/shopping`, `PATCH, DELETE /api/shopping/[id]`, `GET /api/shopping/suggestions` | rescue | shopping list and suggestions |
| `GET /api/eco`, `GET /api/analytics` | insights | points, achievements, score; chart series |
| `PATCH /api/profile`, `POST /api/profile/password` | insights | name; password |

Every write that can earn points returns `{ …, activity: ActivityResult }`.

## 8. Design system

Built by the manager in Wave 0. Compose these; do not restyle them or invent parallel versions. Need something new that two sessions would use? Send `CONTRACT`.

- **Tokens** (`src/app/globals.css`): colours `cream`, `forest`, `forest-soft`, `sage`, `sage-deep`, `oat`, `oat-deep`, `terracotta`, `terracotta-deep`, `ink`, `paper` as Tailwind classes (`bg-forest`, `text-terracotta-deep`…). Use `terracotta-deep`, not `terracotta`, for text or behind white text. Utilities: `.surface` (the white card), `.eyebrow`, `.lift` (hover rise), `shadow-soft`, `shadow-lift`. Headings (`h1`–`h3`, `font-heading`) are Fraunces; body is DM Sans.
- **Layout:** pages render inside the shell's `<main>` (max width, padding and phone tab-bar clearance are already handled). Start every page with `<PageHeader>`. Spacing between page sections: `mt-6`. Grids: `gap-4`.
- **Shared components** (`src/components/shared/`): `PageHeader`, `SectionCard`, `StatCard`, `FoodTile`, `FoodImage`, `FreshnessBadge`, `SafetyNote`, `EmptyState`, `FormField`, `ConfirmDialog`, `DemoBadge`, `toastActivity`, `chart-theme` (colours, axis, grid and bar radius for every Recharts chart).
- **shadcn/ui** (`src/components/ui/`): accordion, alert, alert-dialog, avatar, badge, button, card, chart, checkbox, collapsible, dialog, dropdown-menu, input, label, popover, progress, radio-group, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, toggle, toggle-group, tooltip. Import `cn` from `@/lib/utils`.
- **Icons:** `lucide-react` only.
- **Your own components** go in `src/components/<role>/`.
- **Every list has an empty state. Every button does something. Every form shows per-field errors** (see `src/components/pantry/add-food-form.tsx` and `src/components/auth/auth-form.tsx` for the pattern).
- **Check your pages by eye:** `npm run shot -- /your/path` saves desktop and phone screenshots to `test-results/shots/` (signed in as the demo account) and prints browser console errors. Read the PNGs.

## 9. Photos

All photos are in the repo under `public/images/` with credits in `public/images/CREDITS.md`. No session downloads anything: if a photo is missing, report it.

- Recipe photos: `/images/recipes/<slug>.jpg`. The slugs with photos are listed in `public/images/recipes/README.md`; the recipe dataset must use exactly those slugs.
- Food item photos are chosen by `photoForFood(name, category)` in `src/lib/food-images.ts`; use `<FoodImage>` / `<FoodTile>`, never an `<img>` of your own.

## 10. Streaming and events

None. Every interaction is a plain request and reply.

## 11. Fakes

| Seam | Fake | Owner of the real thing |
| --- | --- | --- |
| Points and achievements | stub body of `recordActivity` in `src/server/insights/events.ts` | insights |
| Expiry reminders | stub body of `syncNotifications` in `src/server/pantry/notifications.ts` | pantry |
| Recipe recommendations | stub body of `getRecommendations` in `src/server/rescue/recommend.ts` | rescue |
| Database in tests | `tests/.tmp/test.db`, built from the migrations by `tests/helpers/global-setup.ts` | manager |
