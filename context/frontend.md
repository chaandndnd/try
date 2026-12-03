# Frontend — gudfood.

The interface as it is today. Updated in the same session as any major change.

## Shape

Next.js App Router with React server components. Pages fetch on the server and render HTML; small client components handle forms and menus and call the API through `api()` (`src/lib/api-client.ts`), then `router.refresh()`.

## Routes

| Route | File | State |
| --- | --- | --- |
| `/` | `src/app/page.tsx` | Landing page. Done. |
| `/login`, `/register` | `src/app/(auth)/…` | Done. Signed-in visitors are redirected to `/dashboard`. |
| `/dashboard` | `src/app/(app)/dashboard/page.tsx` | Done. `requireUser`, `refreshRewards`, then: header with Quick add; stats grid (6 `StatCard`s + `ScoreCard` spanning 2 columns); Use these first (`FoodTile` links, `SafetyNote`); Expiry timeline (14 days as 7 × 2 cells, names listed under it on phones; not a Recharts chart); Reminders (4 newest unread); Rescue My Food (top 3 of rescue's `RecommendationCard`); Eaten and wasted (Recharts, 8 weeks); Recent activity (8 entries with points pills). Components in `src/components/insights/`. Every chart has a text legend and an sr-only data table. Card grids use `grid-cols-1` on phones so long text cannot widen the page. |
| `/inventory`, `/inventory/new`, `/inventory/[id]`, `/inventory/[id]/edit` | `src/app/(app)/inventory/…` | Done. `record-dialog.tsx` (`RecordDialog kind="eat" | "waste"`) sits twice in the stock card of the item page (hidden once finished): it starts at "all of it, today", shows the server's message under the field, then calls `toastActivity` and `router.refresh()`. The list is a server page; filters live in the query string (`search`, `category`, `freshness`, `status=FINISHED`, `sort=expiry-desc`; defaults are left out, unknown values are ignored). Detail shows a stock card, Details, History, Edit and Delete; detail and edit call `findItemDetail` and Next's `notFound()` for an item the user does not have. Components in `src/components/pantry/`: `add-food-form` (exports `FoodItemForm`, used for add and edit), `inventory-filters` (client; every control is a link or `router.push`, no state), `delete-item-button`, `item-history`, `finished-badge`. Freshness chips read "Urgent 2" (label plus count) inside a navigation named "Filter by freshness". |
| `/rescue`, `/rescue/[slug]` | `src/app/(app)/rescue/…` | Done. Server-rendered: "Recommended for you" cards (reason line, have/missing chips), "All recipes" grid, recipe page with ingredients marked In stock or Missing and a numbered method. Filters are plain links in the query string (`?diet=VEG&time=30`), so there is no client code. Components in `src/components/rescue/` (`recipe-card`, `rescue-filters`, `veg-mark`: green or red square with a dot and an aria-label). |
| `/shopping` | `src/app/(app)/shopping/page.tsx` | Done. Server page with client components in `src/components/rescue/`: `shopping-add-form` (a 409 `ALREADY_IN_STOCK` opens an AlertDialog with what is in stock and "Add anyway", which resends with `confirm: true`; `ALREADY_ON_LIST` shows under the field), `shopping-list` (checkbox marks purchased, inline quantity edit on Enter or blur, Undo, delete through `ConfirmDialog`), `suggestions-panel` (one-click Add). Each refreshes the page after a write. |
| `/eco` | `src/app/(app)/eco/page.tsx` | Done. Three `StatCard`s; Food Rescue Score (`ScoreBreakdown`: ring, three parts with their numbers, weights and formula text); five `AchievementCard`s (Locked/Unlocked pill, progress bar, how to earn it, unlock date); `PointsHistory` (scrolls inside its card); "How points are earned" built from `POINTS`. |
| `/analytics` | `src/app/(app)/analytics/page.tsx` | Done. Seven charts in `src/components/insights/analytics-charts.tsx`: consumption (bars), waste (bars), waste-reduction % (line), most-wasted categories (horizontal bars, rupees), expiry trend (stacked; two-line week labels so all nine show on a phone), estimated money saved (bars per month + total), eco points (bars per week + running-total line). Every chart uses the shared chart theme, has one y-axis, a text legend when it has two series, a tooltip, an sr-only data table, an empty state and no entrance animation; `data-testid="chart-*"` with `data-has-data`. |
| `/profile` | `src/app/(app)/profile/page.tsx` | Done. "Your name" and "Change password" forms (`src/components/insights/profile-forms.tsx`: per-field errors from the server; the only browser-side check is that the two new passwords match; for the demo account both forms show a note (`DemoNote`) and the server's 403 appears inside the form (`FormError`)) and an Account card (name, email, member since, items added, records made, account type, `DemoBadge`, Log out). One column on phones. |
| `/notifications` | `src/app/(app)/notifications/page.tsx` | Done. Server page with "New" and "Earlier" sections; each row is a `FoodImage`, a title linking to `/inventory/[id]`, the message, the item's freshness today and the reminder date. `MarkReadButton` and `MarkAllReadButton` (`src/components/pantry/notification-buttons.tsx`) call the API and then `router.refresh()`, which also updates the shell badge. Titles wrap to two lines on phones. |

`src/app/(app)/layout.tsx` is the signed-in shell: it calls `requireUser()`, runs `syncNotifications`, and renders the sidebar (desktop) or the top bar and bottom tab bar (below the `lg` width). `loading.tsx` and `error.tsx` sit beside it; `src/app/not-found.tsx` is global.

## Design system

- **Palette** (tokens in `src/app/globals.css`): cream `#F6F3E8` background, forest `#244B3B` primary, sage `#DCE6D2`, oat `#E8CFAE`, terracotta `#C97C55` accent, ink `#292D29` text, white cards. `terracotta-deep` `#9C4F2B` is the text-safe terracotta. Light theme only.
- **Type:** Fraunces (headings) and DM Sans (body), bundled from `@fontsource-variable/*`, so no network is needed.
- **Shape:** pill buttons, `rounded-3xl` white cards with a hairline border and a soft shadow (`.surface`), `rounded-xl` inputs, generous spacing.
- **shadcn/ui** components in `src/components/ui/` (Radix base, restyled: taller pill buttons, taller inputs).
- **Shared components** in `src/components/shared/`: `PageHeader`, `SectionCard`, `StatCard`, `FoodTile`, `FoodImage`, `FreshnessBadge`, `SafetyNote`, `EmptyState`, `FormField`, `ConfirmDialog`, `DemoBadge`, `toastActivity`, `chart-theme`.
- **Layout components** in `src/components/layout/`: `AppSidebar`, `MobileTopBar`, `MobileTabBar`, `LogoutButton`, `nav-items`.
- **Brand:** `src/components/brand/logo.tsx`.

## Patterns

Two layout traps found in this build: `sr-only` on a `<table>` does not take it out of layout (put it on a wrapper div), and `sr-only` children inside an `overflow-y-auto` list escape the scroll box unless the list is `relative`. Both stretch the page.

- **Forms:** controlled inputs, `FormField` for label + error, submit through `api()`, map `ApiClientError.fields` onto the fields, toast on success. See `src/components/auth/auth-form.tsx` and `src/components/pantry/add-food-form.tsx`.
- **Freshness:** always `<FreshnessBadge>`; lists that show it end with `<SafetyNote>`.
- **Pictures:** `<FoodImage>` chooses a photo from the item name or category (`src/lib/food-images.ts`) and falls back to a category icon on an oat tile.
- **Charts:** Recharts with `src/components/shared/chart-theme.ts`.
- **Accessibility:** labels on every input, `aria-invalid` and `role="alert"` on errors, visible focus rings, a skip link, reduced-motion respected, colour never the only signal.

## Checking the UI

`npm run shot -- /path …` saves desktop (1440×900) and phone (iPhone 15) screenshots of signed-in pages to `test-results/shots/` and prints browser console errors. `--public` skips the login, `--full` captures the whole page.
