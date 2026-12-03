# QA review: gudfood-qa

Base commit `9e992f8`. Reviewed on 2026-12-03 against `context/brief.md` (AC-1 to AC-36). No application source was changed.

**Overall: 32 of 36 criteria pass, 0 fail, 1 partly (AC-9: the demo account exists and is labelled, its history is not built yet), 3 not built yet (AC-7, AC-8, AC-11). Four low-severity faults (F1 to F4) and three notes (F5 to F7); none blocks the demo.**

Checks run: `npm run test` 299 of 299, `npm run typecheck` clean, `npm run lint` clean, `npm run test:e2e` 43 of 43 (20 existing, 23 new in `tests/e2e/qa/`).

## Faults

None is a blocker. Severity is for the demo.

| # | Severity | Page or file | Steps | Expected | Actual | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Low | `/inventory/<unknown or another account's id>`, `/rescue/<unknown slug>` | Open the URL signed in | HTTP 404 | The page shows "Nothing on this shelf" (correct, and it leaks nothing) but answers **HTTP 200**, and the tab title is "Food item" / "Recipe". The API answers 404 correctly. Likely the loading shell streams before `notFound()` runs | pantry (`inventory/[id]`), rescue (`rescue/[slug]`); manager if the cause is `(app)/loading.tsx` |
| F2 | Low | `/analytics` Expiry trend chart | Open at desktop and at 390px | A label under every week | Some week labels are dropped: desktop skips "23 Nov"; phone shows 5 of 9 (2 Nov, 16 Nov, This week, 14 Dec, 28 Dec). Bars stay, so a reader cannot tell which week a bar is | insights |
| F3 | Low (cosmetic) | `/dashboard`, demo account, desktop | Open it | Cards sized to their content | "Expiry timeline" stretches to the height of "Reminders" and leaves a large blank area under its legend | insights |
| F4 | Low (a11y) | `/login`, `/register` | Press Tab once | A "Skip to content" link, as in the app | The skip link exists only in the signed-in shell (`(app)/layout.tsx`); the auth pages have none | manager |
| F5 | Info | Dashboard and inventory photos | Look at Milk | A neutral milk photo | The bottle label is in Chinese characters (already known: milk and curd photo swaps are pending) | manager |
| F6 | Info | Phone, full-page screenshots | Scroll a long page | | The fixed bottom tab bar covers content only in full-page captures (a capture artefact, not seen in a real viewport). Not a fault | none |
| F7 | Info | `POST /api/auth/login` | Wrong password | | Answers 400 with one message for a wrong email and a wrong password (checked: identical bodies). This matches `contracts.md` rule 6, since 401 means signed out. Recorded so nobody reports it again | none |

Things I tried that held up, with the spec that proves each is in the break-it list below.

## Verdict per criterion

Legend: **pass** / **partly** / **not built yet**. "Spec" means a file under `tests/e2e/qa/`; other test names are existing tests I read and ran.

| ID | Verdict | How checked | What I saw |
| --- | --- | --- | --- |
| AC-1 | pass | Preflight: `npm install`, `npm run setup`, then `npm run shot` (starts `next dev`) served the app. No `.env` exists in the worktree | Install and setup ran with no manual step. Not run in a second, never-used folder, so the "fresh machine" part rests on this worktree plus the manager's AC-8 zip test |
| AC-2 | pass | `access.spec.ts` "register rejects a short password and a duplicate email"; `sqlite3` on `tests/.tmp/e2e.db` | 5-character password gives 400; the same email twice, and in upper case, is refused. `User.passwordHash` begins `$2b$12$` (bcrypt, 60 characters) for every row |
| AC-3 | pass | `access.spec.ts` "the session cookie is httpOnly and logout kills it"; `sqlite3` on `Session` | Every cookie is httpOnly. A cookie captured before logout and replayed by hand gets 401. The `Session` table holds a 64-character hash, not the token |
| AC-4 | pass | `access.spec.ts` "every app page redirects ... and every data API answers 401" | 11 app paths all redirect to `/login`; 10 GET endpoints and 12 write endpoints all answer 401 signed out |
| AC-5 | pass | Screenshots `home-desktop.png`, `home-phone.png`, `login-desktop.png` (signed out) | Brand "gudfood.", tagline "Good food. Less waste.", food photography, "Get started" and "Log in" links, green and cream palette with a serif display face. Reads as a food app, not an admin dashboard |
| AC-6 | pass | `visual.spec.ts` "the phone menu lists every section ..."; screenshots `dashboard-desktop.png`, `dashboard-phone.png` | Desktop sidebar lists all 8 sections with an unread badge. At 390px the menu sheet lists all 8, the bottom bar has Home, Inventory, Add, Rescue, Shop, and the bell shows "Notifications, N unread" |
| AC-7 | not built yet | Brief section 5 | `npm run share` not built (manager close-out) |
| AC-8 | not built yet | Brief section 5 | `npm run package` not built (manager close-out) |
| AC-9 | partly | Dashboard and profile screenshots; `visual.spec.ts` | The demo account exists, has 10 items, and is labelled "Demo data" in the sidebar, dashboard and profile. Its history (eaten and wasted records, score, charts) is empty: **not built yet** per the brief. README labelling not checked (README not final) |
| AC-10 | pass | `demo.spec.ts` "the 12-step demo passes on a newly registered account" | All 12 steps asserted in a real browser: Urgent label, "Milk: expiring tomorrow" reminder and badge, Rescue My Food with a reason naming Milk, eaten 1 of 2 L, quantity shows 1 L, eco points rise, savings show ₹66, analytics money, consumption and points charts have data. Passed first time, 4.5 s |
| AC-11 | not built yet | Brief section 5 | Full README not built (manager close-out) |
| AC-12 | pass | `pantry.spec.ts` "the add form shows one message under each wrong field"; `breakit.spec.ts` "bad food input is refused with 400" | 13 bad inputs (zero, negative and huge quantity, negative and huge price, expiry before purchase, unknown category and storage, impossible date, 5000-character name, empty body) all answer 400 with a per-field message and no internals. Bad JSON is below 500 |
| AC-13 | pass | `pantry.spec.ts` "inventory list: search, category, freshness and sort change the list"; `inventory-desktop.png` | Search, category, freshness chips with counts, and sort all work. The Finished tab exists |
| AC-14 | pass | `pantry.spec.ts` "item page: all fields and history, edit saves, delete asks first" | All fields and history shown; edit persists; delete asks first then removes it from the list |
| AC-15 | pass | `tests/unit/freshness.test.ts` (days 30, 8, 7, 3, 2, 1, 0, -1, -30); `visual.spec.ts` safety-wording scan | Every boundary on both sides is tested. The disclaimer "an expiry tracking indicator ... not a food safety guarantee" appears on dashboard, inventory, rescue and notifications. Scanning every page, signed out, demo and new account, at two sizes, finds no "safe to eat", "is safe", "edible" or similar |
| AC-16 | pass | `pantry.spec.ts` "eating and wasting ..."; `breakit.spec.ts` "eating or wasting more than there is ..." | More than remaining, zero, negative, a missing item and a bad date all give 400 and stock stays 2. Eating the rest marks Finished with history kept. Eating before the purchase date and on a future date are refused |
| AC-17 | pass | Same two specs; `events.test.ts` "a waste record earns no points" | Same stock rules; bad reason refused; waste pays no points |
| AC-18 | pass | `src/server/pantry/notifications.test.ts` "running it twice creates no duplicates", "several runs at the same moment ...", "the database itself refuses a second reminder"; `pantry.spec.ts` demo test (page reloaded twice, still 2 reminders) | Reminders at each stage, no duplicates, backed by a database constraint |
| AC-19 | pass | `pantry.spec.ts` "add milk expiring tomorrow ... get the reminder"; `notifications-desktop.png` | List, unread count, mark one read, mark all read, each title links to its item |
| AC-20 | pass | `pantry.spec.ts` "another account gets 'not found'"; `breakit.spec.ts` "another account cannot read or change my item, shopping row or notification" | Account B gets 404 for A's item on GET, PATCH, DELETE, consumption and waste, for A's shopping row (PATCH and DELETE) and for A's notification. B's page shows "Nothing on this shelf" with none of A's data (but see F1 for the status code) |
| AC-21 | pass | `sqlite3` on `Recipe`; `rescue-desktop.png` | 16 recipes. Every one has an image file that exists in `public/`, a cooking time, a veg flag, at least 4 steps and 4 ingredients |
| AC-22 | pass | `rescue.spec.ts` "milk expiring tomorrow: a milk recipe is recommended first ..."; `matcher.test.ts` | Ranked by match with an extra weight for Urgent (25) and Use Soon (10). Each card shows have and missing chips and a line like "Uses your Milk (expires tomorrow) and Bananas (3 days left)" |
| AC-23 | pass | `matcher.test.ts` "ignores expired, finished and zero-quantity items" | Unit test present and passing |
| AC-24 | pass | `rescue.spec.ts` (Vegetarian, Non-vegetarian and Up to 45 min filters; recipe opens with at least 3 steps) | Filters change the URL and the list; recipe detail shows ingredients with In stock marks and the steps |
| AC-25 | pass | `rescue.spec.ts` "shopping list: in-stock warning, add anyway, edit, purchase, undo, delete" | All actions work; pending and completed sections exist |
| AC-26 | pass | Same spec; `shopping.test.ts` | The dialog says "Milk: 1 L" in stock and asks to confirm; "Add anyway" adds it |
| AC-27 | pass | `rescue.spec.ts` "a low-stock suggestion is added with one click ..."; `suggestions.test.ts` | One click adds and the suggestion disappears. A name already listed is not suggested again |
| AC-28 | pass | `shopping.test.ts` "are invisible and untouchable for user B"; `breakit.spec.ts` (404 on PATCH and DELETE) | Unit and browser-level API checks both pass |
| AC-29 | pass | `stats.test.ts` "equal the seeded rows, number by number"; `insights.spec.ts`; `dashboard-desktop.png` | The 7 stats (total, expiring soon, expired, consumed, money saved, eco points, rescue score) are shown and tested against the database |
| AC-30 | pass | `dashboard-desktop.png`, `qa-empty-dashboard-desktop.png`, `insights.spec.ts` | Expiry timeline, Use these first, Recent activity, Eaten-and-wasted chart, Rescue My Food recommendations, Quick add food button and Reminders preview are all present, with an empty state for each on a new account |
| AC-31 | pass | `events.test.ts` (+5, +10, +5 rescue, once only, waste and delete pay nothing); `zero-waste-week.test.ts`; `achievements.test.ts`; `insights.spec.ts` | +5 add, +10 in time, +5 rescue bonus, +20 achievement bonus, stored once each. Refused records (future date, before purchase) awarded no points: total stayed at 5 in my probe |
| AC-32 | pass | `eco-desktop.png`; `insights.spec.ts` | Five achievements, each with progress, "How to earn it", bonus and "Unlocked on" / "Not unlocked yet"; points history list |
| AC-33 | pass | `score.test.ts`; `eco-desktop.png` | Score 0 to 100 with the three weighted parts (50, 30, 20) and the formula written out on screen; "Not enough activity yet" with no records; same input gives the same answer (tested) |
| AC-34 | pass | `stats.test.ts`; `demo.spec.ts` (₹66 after 1 L of ₹132 for 2 L); `analytics-desktop.png` | Quantity eaten × unit price in ₹, labelled "Estimated" and with the formula under the chart; six-month breakdown; each record counted once (tested) |
| AC-35 | pass | `insights.spec.ts` (chart test ids with `data-has-data`); `analytics-desktop.png`, `qa-empty-analytics-*.png` | Seven charts: consumption, waste, waste reduction, most-wasted categories, expiry trend, money saved, points earned. Each has an empty state. See F2 for the label problem on one axis |
| AC-36 | pass | `insights.spec.ts` "profile: rename, change password, log out ..." and "the demo account's password cannot be changed"; `profile-desktop.png` | Name edit, password change needing the current password (wrong current gives 400), log out. Demo account shows a clear note |

## Visual walk

Pages read at desktop (1440) and phone (390): landing, login, register, dashboard, inventory, add food, rescue, shopping, eco points, analytics, notifications, profile. Read for the demo account and, for dashboard, inventory, rescue and analytics, a new account's empty states (`qa-empty-*`).

- **Overflow:** none. `visual.spec.ts` checks `scrollWidth` against `clientWidth` on 9 signed-in pages and 3 public pages at 390px, and on 9 signed-in pages at 1440px, for demo and new accounts. All pass.
- **Console errors:** none on any page in either account (same spec).
- **Look and feel:** consistent across pages: same card radius, serif headings, green and sand palette, same section labels and empty states with an icon, a sentence and a button. Nothing looks like a generic admin dashboard. Food photography on landing, inventory, dashboard and rescue.
- **Empty states:** every section has one, with a next step. None blank.
- **Contrast and clipping:** nothing unreadable or clipped at either size. Long names wrap or truncate (existing specs cover it).
- **Faults from the walk:** F2, F3 above.

## Honesty and wording

- No page, signed out or in, at either size, contains "safe to eat", "is safe", "still safe", "edible" or similar (`visual.spec.ts`).
- The tracking-indicator disclaimer sits on the landing footer, dashboard, inventory, rescue and notifications.
- Money and score are labelled: "Estimated money saved", "An estimate: quantity eaten × ...", "An estimate from the last 30 days of your records" for the score.

## Break-it list (all in `tests/e2e/qa/breakit.spec.ts` and `access.spec.ts`)

| Tried | Result |
| --- | --- |
| Empty login and register forms | Stay on the page with an alert |
| Wrong password versus unknown email | Identical answer, so no account probing |
| Empty shopping item | Alert shown |
| Negative, zero, huge, text and tiny quantities | 400 with a message; tiny (0.0000001) refused |
| Negative and huge price | 400 |
| Expiry before purchase | 400 |
| Eating or wasting more than there is | 400, stock unchanged |
| Eating on a future date, before the purchase date, in year 1900 or 9999 | All 400; no points awarded |
| Double-clicking "Add to inventory" | One item created |
| Double-clicking "Record as eaten" | Recorded once (stock 4 → 3) |
| Back button and reload after logout | Goes to login; no private page shown |
| Another account's item, shopping row or notification by id (pages and API) | 404 everywhere |
| Write request with a foreign `Origin` header | 403 |
| Item named `<img src=x onerror=alert(1)>` | Shown as text; no script ran on inventory, dashboard or notifications |
| 5000-character name; 100000-character password | 400 |
| Odd query parameters (`' OR 1=1--`, bogus sort) | 400, no error page |
| Unknown ids and paths | "Nothing on this shelf" page, no stack text (see F1 for status 200) |
| Password change with a wrong current password | 400 |

## Needs the main checkout

- Nothing needs real credentials.
- AC-1 on a never-used machine, AC-7, AC-8 and Windows cannot be checked here.

## Not checked

- A second browser (only Chromium) and real devices (phone is an emulated 390px viewport).
- Reminders over several real days (the unit tests use a fixed "today").
- `npm run db:reset` followed by a re-run of the demo.
