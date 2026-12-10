# gudfood.

**Good food. Less waste.** A household food-waste tracker, built as a college semester project.

You record the food you buy. gudfood. shows what is close to its expiry date, reminds you, suggests recipes that use it up, keeps a shopping list that knows what you already have, and turns your own records into waste figures, estimated savings and eco points.

It runs entirely on your own computer. There is no online service, no paid API and no AI API behind it.

**On Windows and new to this?** Follow [`START-HERE-WINDOWS.md`](START-HERE-WINDOWS.md) instead: the same steps, one click at a time. To record or present a demo, follow [`DEMO.md`](DEMO.md).

## Contents

1. [Run it](#1-run-it)
2. [Demo account](#2-demo-account)
3. [The 12-step demonstration](#3-the-12-step-demonstration)
4. [Share it](#4-share-it)
5. [Start again from a clean database](#5-start-again-from-a-clean-database)
6. [How it works](#6-how-it-works)
7. [What it is built with](#7-what-it-is-built-with)
8. [Where things are in the code](#8-where-things-are-in-the-code)
9. [Checks and tests](#9-checks-and-tests)
10. [Security](#10-security)
11. [If something goes wrong](#11-if-something-goes-wrong)
12. [Limits and honest notes](#12-limits-and-honest-notes)

## 1. Run it

You need **Node.js 20.9 or newer**. Download the LTS version from <https://nodejs.org> and install it with the default options. To check, open **Windows PowerShell** and run:

```powershell
node --version
```

Then, in PowerShell, go to the project folder and run these three commands:

```powershell
cd path\to\gudfood
npm install
npm run setup
npm run dev
```

Open <http://localhost:3000> in a browser. Press `Ctrl+C` in PowerShell to stop the app.

- `npm install` downloads the packages. It needs the internet once and takes a few minutes.
- `npm run setup` creates the database file (`prisma\dev.db`) and loads the recipes, the achievements and the demo account.
- `npm run dev` starts the app.
- No `.env` file is needed. Every setting has a built-in default (`.env.example` lists the optional ones).

The same commands work in the macOS and Linux terminal.

## 2. Demo account

| | |
| --- | --- |
| Email | `demo@gudfood.app` |
| Password | `gudfood-demo` |

**Everything under this account is sample data made up for demonstrations.** The app shows a "Demo data" label whenever it is signed in.

- It holds eight weeks of history: food bought, eaten and wasted, a shopping list, points and achievements.
- The history is not typed into the database. `prisma/demo-history.ts` replays about 66 actions through the same code the buttons use, so the points, savings and score are what those actions really earn.
- All dates count back from the day you run `npm run setup`, so the demo always has something expiring tomorrow.
- The demo account's name and password cannot be changed, so these sign-in details keep working.

## 3. The 12-step demonstration

Use a **new account**, so every number on screen comes from what you do in front of the audience.

| # | Do this | You should see |
| --- | --- | --- |
| 1 | Open <http://localhost:3000>, click **Get started**, and register with a name, an email and a password of 8 or more characters | You are signed in and taken to the Dashboard |
| 2 | Look at the Dashboard | Every number is 0, and the score says "Not enough activity yet" |
| 3 | Click **Quick add food**. Name `Milk`, category Dairy, quantity `2`, unit `L`, purchase date today, expiry date **tomorrow**, stored in the Refrigerator, price `132`. Click **Add to inventory** | A message says the item was added and you earned 5 points |
| 4 | Open **Inventory** | Milk has an **Urgent** label and "Expires tomorrow" |
| 5 | Open **Notifications** | A reminder "Milk: expiring tomorrow", and a badge with 1 on the bell |
| 6 | Open **Rescue My Food** | Recipes that use milk come first |
| 7 | Read the first recipe card | The reason line names the milk: "Uses your Milk (expires tomorrow)…" |
| 8 | Open **Inventory**, click **Milk**, click **I ate this**, enter `1`, and confirm | A message with the points earned (10 for eating in time, 5 rescue bonus, 20 for the First Food Rescue achievement) |
| 9 | Stay on the Milk page | "Left in stock" now says 1 L, and the History lists what you ate |
| 10 | Open **Eco Points** | 40 points, First Food Rescue unlocked, each award in the points history |
| 11 | Look at the "Estimated money saved" card | ₹66 (1 L of milk that cost ₹132 for 2 L) |
| 12 | Open **Analytics** | The consumption, money-saved and eco-points charts show today's activity |

This exact flow is an automated browser test: `tests/e2e/qa/demo.spec.ts`.

Other things worth showing:

- **Shopping:** add `Milk` to the shopping list while milk is in stock. The app warns "You already have this" and asks before adding it.
- **Waste:** on an item page click **I wasted this**. Stock goes down, the waste charts change, and no points are awarded.
- **Privacy:** register a second account in another browser. It sees none of the first account's food.
- **The demo account**, for charts with eight weeks of history.

## 4. Share it

There are two ways to let someone else use or present the app.

### A. Send the code (recommended for a presentation)

```powershell
npm run package
```

This makes `gudfood.zip` (about 5 MB) in the project folder. Send it to the other person. They install Node.js, unzip the file, open PowerShell in the `gudfood` folder and run the three commands from section 1. Nothing depends on your computer being on.

The zip holds the last saved (committed) version of the source code: no packages, no database, and none of the team's working briefs. It needs [git](https://git-scm.com) to be installed on the computer that makes it.

### B. Share a link on the same Wi-Fi

```powershell
npm run share
```

This builds the app, starts it, and prints a link such as `http://192.168.1.20:3000`. Anyone **on the same Wi-Fi** can open that link while your computer stays on and the PowerShell window stays open. Press `Ctrl+C` to stop sharing.

- The first time, Windows or macOS may ask whether to allow Node.js through the firewall. Choose **Allow**.
- Everyone still has to log in, and each account sees only its own data.
- The link is plain `http`, not `https`. Use it on a network you trust, such as your home Wi-Fi or a phone hotspot, not on public Wi-Fi.
- Anyone with the link can register an account and can use the demo account.
- Use a password you use nowhere else.
- Someone on the same Wi-Fi who keeps typing wrong passwords can block sign-in for an account for a minute at a time (10 wrong tries a minute per account), or all sign-ins and sign-ups for the whole app. If that happens, wait a minute, or stop sharing.
- It is not a public internet link. A person on a different network cannot open it.
- `npm run dev` and `npm run start` are different: they can only be opened from your own computer.

## 5. Start again from a clean database

```powershell
npm run db:reset
```

This deletes `prisma\dev.db` and builds it again with the recipes, achievements and a fresh demo account. **Every account you registered is removed.** Run it before a presentation so the demo data is dated from today. Stop the app first (`Ctrl+C`), then start it again with `npm run dev`.

## 6. How it works

Every rule below is a small file with its own tests. The file is named so you can open it.

### Freshness (`src/lib/freshness.ts`)

Worked out from the expiry date each time a page loads. It is never stored.

| Label | Days until the expiry date |
| --- | --- |
| Fresh | more than 7 |
| Use Soon | 3 to 7 |
| Urgent | 0 to 2 |
| Expired | the date has passed |

**This is an expiry tracking indicator, not a food safety guarantee.** The app never says that something is safe to eat.

### Reminders (`src/server/pantry/reminder-rules.ts`, `notifications.ts`)

| Days left | Reminder |
| --- | --- |
| 4 to 7 | expiring within a week |
| 2 or 3 | expiring within 3 days |
| 1 | expiring tomorrow |
| 0 | expiring today |
| below 0 | past its expiry date |

- Reminders are made when you open the app and when an item is added or edited. There is no background timer, because a local app is not running overnight.
- An item gets one reminder for the stage it is in now, not a backlog of earlier ones.
- The database refuses a second reminder for the same item and stage, so running the check again can never make a duplicate.

### Eating and wasting (`src/server/pantry/records.ts`)

- Recording food as eaten or wasted takes that quantity off the stock.
- You cannot record more than is left. The check and the subtraction are a single database statement, so two requests at the same moment cannot take the stock below zero.
- At zero the item is marked **Finished**. It leaves the kitchen list and keeps its history.
- Deleting an item hides it and keeps its records, so past figures stay true.
- A record cannot be undone.

### Recipes: Rescue My Food (`src/server/rescue/matcher.ts`)

Rule-based matching against 16 recipes in `prisma/data/recipes.ts`. No AI.

1. An ingredient matches an item when one of its keywords is a whole word of the item's name, ignoring capitals and a final "s" or "es". "Tomato" matches "Tomatoes"; "apple" does not match "Pineapple".
2. Only items that are in stock and **not expired** can match. Expired and finished food is never recommended.
3. Staples such as salt, oil and water are optional. They never count as missing.
4. `match % = required ingredients you have ÷ required ingredients`.
5. `score = match % + 25 for each Urgent item used + 10 for each Use Soon item used`.
6. Recipes are sorted by score, then by fewer missing ingredients, then by shorter cooking time.

Eggs, chicken and fish make a recipe non-vegetarian.

### Shopping list (`src/server/rescue/shopping.ts`, `suggestions.ts`)

- **Duplicate warning:** if what you add matches something in stock that has not expired, the app shows what you have and asks before adding it.
- **Suggestions:** items at 25% or less of the quantity you bought, and items finished in the last 14 days. Anything already on the list is not suggested again.

### Eco points (`src/server/insights/points.ts`, `events.ts`)

| Action | Points |
| --- | --- |
| Add a food item | +5 |
| Eat food on or before its expiry date | +10 |
| Rescue bonus: eat it with 0, 1 or 2 days left | +5 more |
| Zero-waste week | +50 |
| Eat food after its expiry date, waste it, or delete it | 0 |

- **Zero-waste week:** a finished Monday-to-Sunday week with at least 3 eaten records and nothing wasted. A week counts from the first Monday on or after the day you registered, so weeks before the account existed earn nothing.
- **Never paid twice:** each award is one stored row with a key naming what earned it, for example `CONSUMED:<record id>`. The database refuses a second row with the same key.

### Achievements (`src/server/insights/achievements.ts`)

| Achievement | How to earn it | Bonus |
| --- | --- | --- |
| First Food Rescue | Eat one item with 0 to 2 days left | +20 |
| Waste Warrior | 15 records of food eaten in time | +50 |
| Smart Shopper | Buy 10 shopping-list items that were not already in stock | +30 |
| Freshness Champion | Finish 10 items with none of them wasted | +40 |
| Zero Waste Week | Complete your first zero-waste week | none (the week pays +50) |

Progress is counted again from your records each time, never added to a running counter. Once unlocked, an achievement stays unlocked.

### Food Rescue Score (`src/server/insights/score.ts`)

A number from 0 to 100, from the last 30 days of your records. It is an estimate, and the Eco Points page shows the three parts behind it.

| Part | Weight | Formula |
| --- | --- | --- |
| Eaten in time | 50 | `eaten in time ÷ (eaten in time + wasted)` |
| Rescues | 30 | `rescues ÷ (rescues + items lost to expiry or spoiling)` |
| Waste trend | 20 | `50 + 50 × (waste before − waste now) ÷ waste before`, kept between 0 and 100 |

- Amounts are measured in "items' worth": half a pack is 0.5, so litres, grams and pieces can be added up.
- "Waste before" is the 30 days before the last 30.
- A part with nothing to measure is left out, and the other weights are scaled up.
- With nothing to measure at all, there is no score: the app says "Not enough activity yet". It never invents a number.

### Estimated money saved (`src/server/insights/savings.ts`)

`quantity eaten × (price paid ÷ quantity bought)`, added up for every record eaten on or before the expiry date. Food eaten after the date adds nothing. Each record is counted once. The figure is in rupees and is always labelled as an estimate.

### Dashboard and analytics (`src/server/insights/stats.ts`, `charts.ts`)

Every number and chart is read from the database when the page loads. The tests compare each dashboard number with a direct database count.

## 7. What it is built with

| Part | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn/ui, lucide-react icons |
| Charts | Recharts 3 |
| Validation | Zod 4 |
| Database | SQLite through Prisma 6 |
| Sign-in | Own code: bcrypt password hashes, sessions stored in the database, an httpOnly cookie |
| Tests | Vitest (rules and database), Playwright (browser) |

Prisma is kept at version 6 on purpose: version 7's SQLite driver can need a C++ compiler on Windows.

## 8. Where things are in the code

| Folder | What is in it |
| --- | --- |
| `src/app/` | The pages and the API routes. `(auth)` is login and register; `(app)` is everything behind sign-in; `api` is what the browser calls to save changes |
| `src/server/pantry/` | Inventory, eating and wasting, reminders |
| `src/server/rescue/` | Recipes, the matcher, the shopping list |
| `src/server/insights/` | Points, achievements, score, savings, dashboard numbers, chart data |
| `src/lib/` | Shared code: sign-in, dates, freshness, validation, the API wrapper |
| `src/components/` | Screen components. `ui` is shadcn/ui; `shared` is the app's own building blocks |
| `prisma/` | The database design (`schema.prisma`), its migrations, the recipes, and the demo data |
| `scripts/` | The commands behind `npm run setup`, `share`, `package` and `shot` |
| `tests/` | Test helpers and the browser tests (`tests/e2e/`). Rule tests sit beside the code as `*.test.ts` |
| `context/` | Design notes: the specification, the rules every part follows, and descriptions of the backend and frontend |

**How a click reaches the database:** the browser calls a route under `src/app/api/`. Every route is wrapped by `apiRoute()` (`src/lib/api.ts`), which checks the session, then calls a function in `src/server/`. Every one of those functions takes the signed-in user's id first and uses it in the database filter. That is what keeps each account's data private.

## 9. Checks and tests

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm run test` runs the rule and database tests against its own temporary database. It does not touch your data.

The browser tests need a one-time browser download:

```powershell
npx playwright install chromium
npm run test:e2e
```

`npm run test:e2e` builds the app, starts its own copy on its own port with its own database, and drives a real browser through it.

## 10. Security

- **Passwords** are stored only as bcrypt hashes.
- **Sessions** are random tokens. The database stores only a hash of each token, the cookie is httpOnly, and logging out deletes the session on the server.
- **Every page and API route checks the session on the server.** Signed out, pages redirect to the login page and the API answers 401.
- **Ownership:** another account's item, record, notification or shopping item answers "not found", on pages and on the API.
- **Input** is validated with Zod on the server before it is used. All database access goes through Prisma with parameters, never text glued into SQL.
- **Requests from other websites** to change data are refused.
- **Attempt limits:** wrong passwords are limited per account, and sign-ups for the whole app.
- **Local by default:** the app listens only on your own computer unless you run `npm run share`.

An independent review of the code is in `context/team/reviews/security.md`.

## 11. If something goes wrong

| What you see | What to do |
| --- | --- |
| `node` is not recognised | Install Node.js from <https://nodejs.org>, then close and reopen PowerShell |
| "Node.js … is too old" | Install the current LTS version of Node.js |
| "running scripts is disabled on this system" when you run `npm` | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell, answer `Y`, and try again. Or use Command Prompt instead of PowerShell |
| "Packages are not installed yet" | Run `npm install` |
| The page says the database or a table is missing | Run `npm run setup` |
| A message that port 3000 is already in use | Another copy of the app is running. Close its window, or press `Ctrl+C` in it |
| "Too many attempts" when logging in | Wait one minute |
| The demo data looks out of date | Run `npm run db:reset` |
| `npm install` fails part-way | Check the internet connection and run it again |

## 12. Limits and honest notes

- **Windows:** the app was built and tested on macOS. It avoids everything known to cause trouble on Windows (no native modules, no shell-specific scripts), but its first run on Windows is the one you do. Try it well before a presentation.
- **Self-reported:** points, savings and the score come from what you record. Someone who records food they did not eat will get points for it.
- **Estimates:** the money saved and the score are estimates, and are labelled that way everywhere.
- **Freshness is not food safety.** The labels follow the date you typed in. Always check food yourself.
- **One computer:** data lives in one file on the computer running the app. There is no sync between computers and no backup.
- **Reminders appear inside the app only.** There is no email or phone notification.
- **`npm audit`** reports advisories in Prisma's command-line tool. That tool is used during setup, not by the running app.
- **Photos** are from Wikimedia Commons under free licences. Credits are in `public/images/CREDITS.md`.
