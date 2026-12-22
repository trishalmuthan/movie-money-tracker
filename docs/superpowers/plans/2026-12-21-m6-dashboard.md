# M6 Dashboard: Implementation Plan

**Goal:** Open the app and see what your moviegoing costs: what you spent, what each movie cost you, and how this year compares with last year. This is the last milestone in v1.

**Spec:** [`docs/superpowers/specs/2026-10-14-movie-money-tracker-design.md`](../specs/2026-10-14-movie-money-tracker-design.md), §4 (money rules), §5.1 (Dashboard). This PR updates the spec for the decisions below.

**Workflow:** same as M4. Each task becomes an issue, a branch and a PR, merged on green CI.

## Decisions for this milestone

- **"Spent" is the headline, and it's money that left your bank:** gift cards when you buy them, plus fees and tickets paid by bank, minus refunds to your bank. Over all time it equals your sheet's total.
- **Everything counts on its own date.** A card bought in November 2025 is 2025 spending, even if your sheet has it on the 2026 tab.
- **Two cost figures, each saying what it covers:**
  - **Cost per movie:** your subscription plus your own tickets, after gift card discounts, divided by movies you saw.
  - **Cost per ticket:** everything you spent, divided by every ticket, guests' included. This is your sheet's "Cost/Ticket".
- **Two savings figures, never added together,** because the first already includes some of the second:
  - **Saved vs. full price:** what your movies would have cost at the chain's ticket price, minus what they cost you.
  - **Gift card discounts:** card value minus what you paid.
- **No gift card balances.** You see those in the theatre's app, and small card uses aren't logged here.
- **The dashboard becomes the home page.** Activity moves to `/activity`. The phone tab bar holds five, so Dashboard takes Gift card's place, and "Add a gift card" sits beside "Add a refund" on Activity.
- **It opens on the latest year with anything in it.** On January 1 you see last year, not a page of zeros.
- **Charts are drawn with plain HTML and CSS.** One simple bar chart doesn't need the charting library the spec named.
- **No Playwright test.** The spec asked for one, but it means a browser download in CI, and every UI PR is already checked in a real browser.

## Global constraints

- Everything from the earlier plans still applies: integer cents, `/api/v1`, the typed client regenerated, the quality gates, and a browser check at desktop width and 360 px for UI PRs.
- The backend does all the money maths. The frontend only formats it.
- Real figures never go in the public repo. PRs say only whether the totals matched.

## Review focus

1. **The parts always add up.** Categories add up to Spent, months add up to their year, and years add up to all time. *(Task 1)*
2. **A month can be negative** when a refund is bigger than the spending. *(Tasks 1, 3)*
3. **A period with no movies** shows "—" for the per-movie and per-ticket figures, not $0.00 or an error. *(Tasks 1, 2)*
4. **A brand-new, empty app** shows how to start, not a wall of zeros. *(Task 2)*
5. **Old links and the Back button** still land on the right page after Activity moves. *(Task 2)*

## Reference scenario (made-up)

One chain with a $13.00 ticket price.

| Date | Entry |
| --- | --- |
| 2025-11-10 | $40.00 for a $50.00 gift card |
| 2025-11-20 | $10.00 fee, bank |
| 2025-11-25 | *Night Harbor*, free, 1 guest |
| 2025-12-05 | $4.00 refund to bank |
| 2026-01-20 | $10.00 fee, gift card (really $8.00) |
| 2026-01-25 | *Paper Moons*, bank: $6.00 for me, $12.00 for 2 guests |
| 2026-02-03 | *The Lantern Road*, free |

| | 2025 | 2026 | All time |
| --- | --- | --- | --- |
| Spent | $46.00 | $18.00 | $64.00 |
| Movies / tickets | 1 / 2 | 2 / 4 | 3 / 6 |
| Cost per movie | $10.00 | $7.00 | $8.00 |
| Cost per ticket | $23.00 | $4.50 | $10.67 |
| Saved vs. full price | $3.00 | $12.00 | $15.00 |
| Gift card discounts | $10.00 | $0.00 | $10.00 |

Spent by month: Nov 2025 $50.00, Dec 2025 −$4.00, Jan 2026 $18.00, Feb 2026 $0.00.

Spent by category:

| | 2025 | 2026 |
| --- | --- | --- |
| Gift cards | $40.00 | $0.00 |
| Subscription | $10.00 | $0.00 |
| My tickets | $0.00 | $6.00 |
| Guest tickets | $0.00 | $12.00 |
| Refunds | −$4.00 | $0.00 |

---

## Tasks

### Task 1: Dashboard numbers · `feat/…-dashboard-api`

- **Scope:**
  - `GET /dashboard`: figures for each year with entries and for all time, spending by category for each, and for each month its spending by category and number of movies.
  - Reuses the existing money rules, adding cost per ticket and the category split.
- **Acceptance:**
  - The reference scenario gives exactly the tables above.
  - Categories, months and years add up to Spent, on the reference scenario and on a scratch copy of your real data. *(Review focus 1, 2)*
  - On that copy, all-time Spent equals your sheet's two totals added together.
  - A year with only a gift card has no cost per movie or per ticket. *(Review focus 3)*

### Task 2: Dashboard page · `feat/…-dashboard-page`

- **Scope:**
  - The home page: a year picker (each year, and All time) kept in the URL, Spent as the headline, then movies, cost per movie, cost per ticket and the two savings. Each has a short line saying what it covers.
  - The current year is labelled "so far".
  - The navigation changes above, and "Cash out" on Activity becomes "Spent" to match.
- **Acceptance:**
  - Picking a year changes every figure, and reloading keeps it.
  - With no 2027 entries, opening the app in January 2027 shows 2026.
  - An empty app links to Log a visit, Add a gift card and Import. *(Review focus 4)*
  - `/activity` works with its filters. Saving or cancelling an entry returns there. *(Review focus 5)*

### Task 3: By month and year over year · `feat/…-dashboard-charts`

- **Scope:**
  - A bar for each month's spending, split into gift cards, subscription and tickets, with the number of movies beneath it. Tapping a month opens it in Activity.
  - A year-over-year table: each category, Spent, movies and cost per movie, with one column per year.
- **Acceptance:**
  - December 2025 shows as −$4.00 without breaking the chart. *(Review focus 2)*
  - Every value can be read without colour or hovering, and by a screen reader.
  - Twelve months fit at 360 px without sideways scrolling.

---

## After this

v1 is done: every milestone merged, your history imported, and totals matching your sheet.
