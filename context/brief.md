# gudfood. — brief

Status: approved 2026-12-03 (Gate 1 and Gate 2, by plan approval)

## Goal
A local full-stack web app where a household tracks its food, sees what is expiring, gets reminders, finds recipes that use it up, and sees waste, savings and points from real records. It is a college semester project. Success = the 12-step demo (below) works first time on a laptop that has never seen the project, and the code is simple enough to explain in a viva.

## Users
Students and faculty at a demonstration. One household per account; several accounts can exist on one machine and never see each other's data. A handful of users at most. Nobody outside the room: the app runs on a laptop.

## Scope
### v1
Everything in sections 1 to 20 of the original request: all 13 pages, plus `npm run share` (same-Wi-Fi link) and `npm run package` (zip for a friend's laptop).

### Later
Public internet link, online deployment, email or push reminders, dark theme, barcode scanning.

### Never
Paid or AI APIs, Firebase, Supabase, Neon, any external backend, Azure, `deploy.ps1`.

## The 12-step demo (AC-10)
1. Register and log in.
2. Open the dashboard.
3. Add milk with an expiry date of tomorrow.
4. See the milk marked Urgent.
5. See the expiry reminder.
6. Open Rescue My Food.
7. See recipes that use the milk.
8. Record the milk as consumed.
9. See the inventory quantity update.
10. See eco points update.
11. See estimated savings update.
12. Open analytics and see the activity reflected.

## Features and acceptance criteria
Every criterion is something a person or a test can observe. Every criterion has exactly one owner.
Owner: **M** = manager, **P** = `gudfood-pantry`, **R** = `gudfood-rescue`, **I** = `gudfood-insights`.

| ID | Criterion (observable) | Owner |
| --- | --- | --- |
| AC-1 | Fresh copy: `npm install`, `npm run setup`, `npm run dev` gives a working app at `localhost:3000`. No `.env`, no other manual step | M |
| AC-2 | Register with email + password (min 8 chars, duplicate email rejected). Password stored only as a bcrypt hash | M |
| AC-3 | Login sets an httpOnly session cookie. Logout deletes the session on the server; the old cookie stops working | M |
| AC-4 | Every app page redirects a signed-out visitor to `/login`; every data API returns 401 | M |
| AC-5 | Landing page: brand, tagline, food photography, register/login links, palette and typography per spec | M |
| AC-6 | App shell: desktop sidebar with all sections; mobile navigation at 390px; unread-notification badge | M |
| AC-7 | `npm run share` serves on the local network and prints the link | M |
| AC-8 | `npm run package` makes a zip that, unpacked in a new folder, passes AC-1 | M |
| AC-9 | Seed creates a demo account with realistic history, labelled as demo data in the app and README | M |
| AC-10 | The 12-step demo passes as an automated browser test on a newly registered account | M |
| AC-11 | README: exact Windows PowerShell commands to install, run, reset and demo, plus a "How it works" section with every rule and formula | M |
| AC-12 | Add item with all fields. Rejects quantity ≤ 0, negative price, expiry before purchase date, unknown category/storage, with a message per field | P |
| AC-13 | Inventory list with freshness badge; search by name; filter by category and by freshness; sort by expiry both ways | P |
| AC-14 | Item detail shows all fields and its consumption/waste history; edit saves; delete asks to confirm, then removes it from inventory | P |
| AC-15 | Freshness: >7 days Fresh, 3–7 Use Soon, 0–2 Urgent, past Expired, unit-tested at every boundary. UI says it is a tracking indicator, not a safety guarantee. No "safe to eat" wording anywhere | P |
| AC-16 | Record consumption (quantity, date): stock goes down; more than remaining is rejected; reaching zero marks the item Finished and keeps its history viewable | P |
| AC-17 | Record waste (quantity, date, one of 4 reasons): same stock rules; awards no points | P |
| AC-18 | Reminders are created by backend logic at 7 days, 3 days, 1 day, today, expired. Running it twice creates no duplicates (database constraint + test) | P |
| AC-19 | Notifications page: list, unread count, mark one / mark all read, each links to its item | P |
| AC-20 | User B gets "not found" for user A's item, record or notification by ID, on pages and API (automated test) | P |
| AC-21 | At least 12 recipes from a local dataset, each with photo, time, veg flag, ingredients, steps | R |
| AC-22 | Recommendations ranked by ingredient match, with expiring items weighted higher. Each shows have / missing ingredients and a "why" line naming the expiring items | R |
| AC-23 | Expired and finished items never count as available (unit test) | R |
| AC-24 | Vegetarian / non-vegetarian and cooking-time filters work; recipe detail shows instructions | R |
| AC-25 | Shopping list: add, edit quantity, mark purchased, un-mark, delete; pending and completed sections | R |
| AC-26 | Adding something already in stock shows a warning with the current quantity and asks to confirm | R |
| AC-27 | Low-stock and recently-finished suggestions; one click adds to the list; anything already listed is not suggested again | R |
| AC-28 | User B cannot read or change user A's shopping items (automated test) | R |
| AC-29 | Dashboard shows the 7 stats; each equals a database query (test compares against seeded counts) | I |
| AC-30 | Dashboard sections: expiry timeline, Use these first, recent activity, waste-reduction chart, Rescue recommendation, Quick Add button, notifications preview | I |
| AC-31 | Points: +5 add item, +10 consume before expiry, +5 rescue bonus, +50 zero-waste week, achievement bonuses. Each is a stored transaction; the same trigger never pays twice (unique key + test); waste and delete pay nothing | I |
| AC-32 | Five achievements with progress, how-to-earn text and unlock date; points history list | I |
| AC-33 | Food Rescue Score 0–100 from real records, formula shown on screen; "not enough activity yet" when there are none; deterministic tests | I |
| AC-34 | Money saved = quantity eaten before expiry × unit price, in ₹, labelled "estimate", with a monthly breakdown; each record counted once | I |
| AC-35 | Analytics: 7 Recharts charts (consumption trend, waste trend, most-wasted categories, expiry trend, money saved, points earned, waste reduction) from the database, with empty states | I |
| AC-36 | Profile: edit name, change password (needs current password), log out | I |

## Data
- **Stored:** accounts (name, email, bcrypt password hash), sessions (hash of the cookie token), food items, consumption and waste records, notifications, shopping items, points and achievements. Recipes and the achievement catalogue are shared reference data.
- **Where:** one SQLite file, `prisma/dev.db`, on the laptop. Never committed, never sent anywhere.
- **Sensitivity:** low. The only personal data is name and email. Passwords are never stored.
- **How long:** until the user runs `npm run db:reset` or deletes the file.
- **Deletion:** deleting a food item hides it and keeps its records so analytics stay truthful.

## Integrations
None. No outside system is called at run time. Fonts and photos are bundled in the project.

## Quality bar
- **Security:** bcrypt password hashes; httpOnly session cookie checked against the database on every request; every query filtered by the signed-in user's id; another user's record answers "not found"; Zod validation on every input; same-origin check on writes.
- **Speed:** pages feel instant on a laptop with a few hundred rows.
- **Load:** one or two people.
- **Cost:** zero.
- **Accessibility:** readable contrast, visible focus, labels on every input, colour never the only signal.
- **Honesty:** freshness is a tracking indicator, never a safety claim; savings and scores are labelled as estimates.

## Decisions I'm making for you
Small choices taken without asking. Veto any of them.

| Decision | Why |
| --- | --- |
| Next.js 16, React 19, Tailwind 4, shadcn/ui, Recharts 3, Zod 4. **Prisma pinned to 6.19, not 7** | Prisma 7's SQLite driver is a native module that can need a C++ compiler on Windows. Prisma 6 ships ready-made binaries |
| No `.env` needed. Defaults are built in; `.env.example` lists optional overrides | One less setup step to go wrong. Also I never touch `.env` |
| Own sign-in: `bcryptjs` + a `Session` table + httpOnly cookie. No auth library | Pure JavaScript (Windows-safe), about 150 lines you can explain line by line, real server-side logout |
| Reminders run when you open the app and when an item is added or edited. No background timer | A local app is not running overnight. The database constraint makes re-running harmless |
| One reminder for the stage an item is in now, not a backlog of earlier stages | Milk added with expiry tomorrow gets "expires tomorrow", not three reminders at once |
| "Rescued" = eaten while Urgent (0–2 days left) | Makes First Food Rescue and the score concrete. The demo milk counts |
| Score = 50% eaten-vs-wasted share + 30% share of Urgent items rescued + 20% waste trend vs the previous 30 days | Simple, explainable, shown on screen |
| Zero-waste week = a finished Mon–Sun week with at least 3 consumption records and no waste | Stops an empty week from earning points |
| Deleting an item hides it but keeps its records | Analytics, savings and points stay truthful |
| Eggs count as non-vegetarian | Indian convention, matches the ₹ context |
| Photos: free-licence images from Wikimedia Commons, downloaded into the project and credited in `public/images/CREDITS.md`. I look at each one before using it. (Changed 2026-12-03 from Unsplash: its search needs an API key) | Works offline at the demo; proper attribution |
| Item photos are chosen by name keyword, falling back to a category photo | Users don't upload images |
| Light theme only | The palette given is light |
| Dates are whole calendar days in the laptop's time zone | "Expires tomorrow" means tomorrow where you are |
| Tests: Vitest for rules and API, Playwright for the demo flow | Directly covers "a step breaks live" |
| Local git only. No GitLab push, no `deploy.ps1` | You said local, no Azure |
| Next.js "Cache Components" switched off (`cacheComponents: false`) | Every page is personal to the signed-in user, so nothing is cacheable; the classic request-time model is far easier to explain |
| Fonts (Fraunces, DM Sans) come from npm packages, not Google's servers | Works with no internet |
| Playwright pinned to 1.63.0 | Matches the browser already installed on the Mac |
| A screenshot tool, `npm run shot`, for checking pages by eye | Every session verifies its own UI |

## Assumptions
- Local only: no Azure, no GitLab push, no `deploy.ps1` (answered 2026-12-03).
- The app is built and tested on macOS; the demo may run on a Windows laptop. **Windows is untested until SoulLess Baboon or their friend runs it.**
- Sharing: (1) `npm run package` zip, the recommended route for the presentation; (2) `npm run share` for a same-Wi-Fi link. A public internet link is out of scope.
- Node.js 20.9 or newer on any machine that runs it.
- `npm audit` reports 4 advisories in Prisma 6's command-line tool (dev-only, not in the running app). Fixing them means Prisma 7, which is rejected above.

## Open questions
- A public link for a friend on a different network (needs a tunnel; not in v1).

## Risks
| Risk | Early sign | Plan |
| --- | --- | --- |
| Won't run on Windows. **I can only test on macOS** | Install error on the friend's laptop | No native modules, no shell-specific scripts, pinned lockfile, `npm run doctor` that explains what's wrong, AC-8 zip test. First Windows run is yours: do it days before the demo |
| A demo step breaks live | Playwright demo test fails | AC-10 automated, `npm run db:reset` to return to a known state in seconds |
| Can't explain the code | A rule needs three files to follow | Each rule is one small tested file (`freshness`, `score`, `points`, `matcher`), README "How it works", formula shown in the app |
| Three sessions drift in look | Pages look different in review | I build the design system and shared components first; devs only compose them |

## Only SoulLess Baboon can do
In order.

| # | Step | When |
| --- | --- | --- |
| 1 | Open 3 terminal tabs and paste one line I print into each. The line sets the session's name, model, effort, permission mode and working copy: nothing to rename or configure. Watch each ~2 minutes until it prints `PREFLIGHT DONE`, then tell me "launched" | After Wave 0 |
| 2 | Paste 2 reviewer lines the same way | After the builders are merged |
| 3 | Send `gudfood.zip` to your friend. They install Node.js LTS from nodejs.org, then run 3 commands from the README | Before demo day |
| 4 | If macOS asks "allow incoming connections" for Node when using `npm run share`, click Allow | First share |
