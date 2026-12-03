# gudfood. — Good food. Less waste.

A college semester project: a household food-waste tracker. Users record the food they buy, see what is expiring, get reminders, find recipes that use it up, keep a shopping list, and see waste, estimated savings and eco points from their own records. **It runs locally only.** No Azure, no deploy, no external services. `npm run dev` and `npm run start` listen on this computer only (`127.0.0.1`); only `npm run share` opens it to the home network.

Address the user as **SoulLess Baboon**.

## Commands

```bash
npm install          # packages
npm run setup        # prisma generate + migrate + seed (recipes, achievements, demo account)
npm run dev          # http://localhost:3000
npm run db:reset     # delete prisma/dev.db and set up again

npm run typecheck    # next typegen + tsc
npm run lint
npm run test         # Vitest: unit + database tests (own SQLite file in tests/.tmp)
npm run test:e2e     # Playwright: builds and starts its own server on its own port
npm run build
npm run share        # same-Wi-Fi link (builds, then serves on the home network)
npm run package      # gudfood.zip of the last commit, to send to someone

npm run shot -- /dashboard /inventory   # signed-in screenshots (desktop + phone) into test-results/shots/
npm run db:migrate -- --name <name>     # manager only: new migration after a schema change
```

Demo account: `demo@gudfood.app` / `gudfood-demo` (sample data, flagged `isDemo`).

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind 4 · shadcn/ui (Radix) · lucide-react · Recharts 3 · Zod 4 · Prisma **6.19** + SQLite · bcryptjs · Vitest · Playwright 1.63.

**This is not the Next.js in your training data.** Before using a Next API you have not used in this repo, read the matching page in `node_modules/next/dist/docs/` (see `AGENTS.md`).

## Invariants: do not break these

1. **No `.env` is needed, read or created.** Defaults live in `src/lib/env.ts` and `scripts/env.mjs`. `.env.example` documents optional overrides.
2. **Every query is filtered by the signed-in user's id.** Service functions in `src/server/**` take `userId` first. Another user's record is "not found" (404), never 403.
3. **Every API route is wrapped in `apiRoute()`** (`src/lib/api.ts`); every page under `(app)/` calls `requireUser()`. The session is checked against the database on every request.
4. **Freshness is a tracking indicator, never a safety claim.** No "safe to eat" wording anywhere.
5. **Points are never awarded twice** (`EcoPointsTransaction` unique `(userId, dedupeKey)`), and never for waste or deletes. **Reminders are never duplicated** (`Notification` unique `(foodItemId, type)`).
6. **Stock never goes negative.** An item at zero becomes `FINISHED` and keeps its history. Delete is a soft delete.
7. **Dates are calendar days** (`YYYY-MM-DD`, stored as UTC midnight). Use `src/lib/dates.ts`, never ad-hoc `Date` arithmetic.
8. **No native modules and no shell-specific npm scripts**: the app must install and run on Windows. That is why Prisma is pinned to 6.19 and npm scripts go through `scripts/run.mjs`.
9. **No network at run time.** Fonts are npm packages; photos are in `public/images/` with credits in `public/images/CREDITS.md`.
10. **`cacheComponents` stays off.** Every page is per-user and rendered on request.
11. **Listen on `127.0.0.1` everywhere except `npm run share`**, and never read the caller's address from a request header: there is no trusted proxy, so the limiter keys on the account or the whole app.

## Conventions

- Layers, error shapes, seams and the design system: `context/contracts.md`. Read it before adding code.
- Shared UI lives in `src/components/shared/`; compose it instead of restyling.
- Tests sit beside the code (`src/server/<domain>/*.test.ts`); helpers in `tests/helpers/`.
- Comment the top of every file with what it is for. The owner must be able to explain it in a viva.
- Commits: at most 2 lines, no attribution.

## Documentation rule

`context/backend.md` and `context/frontend.md` describe the repo as it is. **Refresh them in the same session as any major change** (architecture, a new module, a changed contract, how it runs). A backend-only change touches `backend.md` only.

- `context/brief.md`: the spec and acceptance criteria.
- `context/contracts.md`: the rules and seams every session builds to.
- `context/team.md`: the kickoff board (who owns what, what is merged). Not in `gudfood.zip`.

## Status

Built and reviewed (2026-12-03). All 13 pages, every feature in `context/brief.md`, `npm run share`, `npm run package`, the demo account with eight weeks of replayed history, and the full README are on `main`. Three builder sessions and two reviewers (security, QA) are merged; every review finding is fixed or recorded as accepted in `context/team.md`.

Checks on `main`: 322 unit and database tests, 45 browser tests (including the 12-step demo, `tests/e2e/qa/demo.spec.ts`), typecheck, lint and build.

**Windows is untested.** The first run there, from `gudfood.zip`, is still to do.
