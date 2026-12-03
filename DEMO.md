# gudfood. — demo recording script

A walkthrough of every feature, about 10 minutes long, in two parts:

- **Part 1** uses a brand-new account, so the audience watches every number change live.
- **Part 2** uses the demo account, which has eight weeks of history and full charts.

Words in **bold** are the buttons and links to click. Lines in *italics* are things to say.

---

## Before you record (2 minutes)

1. In the terminal, stop the app with `Ctrl+C`, then run:

   ```powershell
   npm run db:reset
   npm run dev
   ```

   This dates the demo data from today.
2. Open <http://localhost:3000> in Chrome, full screen, at 100% zoom.
3. Have a made-up account ready, for example `riya@test.com` with the password `riya12345`.

---

## Part 1: Live flow on a new account (about 5 minutes)

### 1. Landing page

Scroll slowly through the hero photo, the freshness key, the food strip, "What it does" and "How it works".

*"It runs locally and privately, with no paid APIs."*

### 2. Register

Click **Get started**, then fill in a name, the email and the password.

Optional: first type a 5-character password to show the error message under the field.

### 3. Empty dashboard

Point at the zeros and at "Not enough activity yet".

*"Nothing is invented. Every number comes from records."*

### 4. Add milk

Click **Quick add food** and fill in:

| Field | Value |
| --- | --- |
| Name | `Milk` |
| Category | Dairy |
| Quantity | `2` |
| Unit | `L` |
| Purchase date | today |
| Expiry date | **tomorrow** |
| Stored in | Refrigerator |
| Estimated price | `132` |

Click **Add to inventory**. A message shows that you earned 5 points.

### 5. The Urgent label

Open **Inventory**. Milk has an **Urgent** label and says "Expires tomorrow".

Point at the note at the bottom of the page: *"This is a tracking indicator, not a food safety guarantee."*

### 6. The reminder

Point at the number on the bell, then open **Notifications**. It shows "Milk: expiring tomorrow".

Click the reminder's title to show that it opens the Milk page.

### 7. Rescue My Food

Recipes that use milk come first. Read one reason line aloud: "Uses your Milk (expires tomorrow)…".

1. Point at the chips that show which ingredients you have and which are missing.
2. Click **Vegetarian**, then **Up to 15 min**, to show the filters.
3. Open **Banana Milkshake**. Show each ingredient marked as In stock or Missing, and the numbered method.

### 8. Shopping duplicate warning

Open **Shopping**, type `Milk` and click **Add to list**.

A box says "You already have this" and shows the milk you have. Click **Cancel**.

*"It stops you buying what you already have."*

### 9. Eat the milk

Open **Inventory**, click **Milk**, click **I ate this**, enter `1` and confirm.

The message shows the points:

- 10 for eating it before the expiry date
- 5 rescue bonus, because it was eaten with 0 to 2 days left
- 20 for unlocking the First Food Rescue achievement

"Left in stock" drops to 1 L, and the History section lists the record.

Optional: click **I ate this** again and enter `5`. The message "Only 1 L left" shows that stock can never go below zero.

### 10. Eco Points

Open **Eco Points**. It shows 40 points, **First Food Rescue** unlocked, and every award in the points history.

### 11. Money saved

On the same page, "Estimated money saved" shows ₹66.

*"That is 1 litre of a ₹132, 2-litre pack. It is labelled as an estimate."*

### 12. Analytics

Open **Analytics**. The consumption, money-saved and eco-points charts show today's activity.

---

## Part 2: Every feature, on the demo account (about 4 minutes)

### 13. Switch to the demo account

Open **Profile** and click **Log out**. Log in with:

- Email: `demo@gudfood.app`
- Password: `gudfood-demo`

Point at the "Demo data" label.

### 14. A full dashboard

Scroll through:

- the seven stat cards (₹1,254 saved, 770 points, score 91)
- "Use these first" and the 14-day expiry timeline
- reminders and Rescue recipes
- the eaten-and-wasted chart and recent activity

### 15. Inventory tools

1. Type `mil` in the search box, then clear it.
2. Click the **Urgent** chip, then **All** again.
3. Pick a category from the category menu.
4. Click the sort button (**Soonest first**) to flip the order.
5. Open the **Finished** tab. *"Used-up items keep their history."*

### 16. Record waste

Open **Bread**, which has expired. Click **I wasted this**, choose the reason **Expired** and confirm.

*"Stock goes down, and waste never earns points."*

### 17. Edit and delete

On any item:

1. Click **Edit**, change the notes and save.
2. Click **Delete** to show the confirmation box, then click **Keep it** (or delete the item).

### 18. Shopping

Open **Shopping**.

1. Show the "To buy" and "Bought" lists.
2. Under "You might need", click **Add** on a suggestion.
3. Tick an item as bought, then click **Undo**.

### 19. Eco Points

Open **Eco Points** and show:

- the Food Rescue Score, with its three parts and the formula for each
- the five achievement cards: four unlocked, one with a progress bar
- "How points are earned"

### 20. Analytics

Open **Analytics** and scroll through all seven charts: consumption, waste, waste-reduction progress, most-wasted categories, expiry trend, money saved, and eco points.

### 21. Notifications

Open **Notifications**. Click **Mark as read** on one reminder, then **Mark all as read**. The number on the bell clears.

### 22. Profile

Open **Profile** and show the account card. Try to change the name: it is refused for the demo account, by design, so the demo sign-in always works.

### 23. Phone view (optional)

Press `Cmd+Option+I` (Mac) or `F12` (Windows), click the phone icon and choose an iPhone. Show the bottom tab bar and one page.

---

## Closing line (30 seconds)

*"It runs locally with three commands. The 12-step demo is an automated test, and the score and savings formulas are shown on screen and in the README."*

---

## Tips

- If anything goes wrong while recording, stop the app with `Ctrl+C`, run `npm run db:reset`, then `npm run dev`, and start again.
- Record Part 1 and Part 2 as separate clips if you want to edit them together afterwards.
- `npm run db:reset` deletes every account you registered and rebuilds the demo account, so the new email from Part 1 can be used again.
