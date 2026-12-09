# Bench Book — MVP Specification

## Scope sentence

Hobbyist watch and camera collectors waste time remembering when each piece was last serviced. The smallest version is one screen that records each item's last service date and interval, then shows what is due, due soon, or overdue.

## The problem

A collector with a few mechanical watches and film cameras has service dates spread across receipts, notes, and memory. Missing an interval is expensive: a watch movement can wear faster, and a camera's light seals or shutter can fail at the worst time. A calendar reminder works for one item, but it does not show the whole shelf at a glance or make it easy to log a service.

## What the MVP does

1. **Add gear.** A form records:
   - name (required, 1–60 characters),
   - type (Watch or Camera),
   - last service date (required, not in the future),
   - service interval in months (1–120, default 24),
   - optional note (up to 140 characters).
2. **Calculate the next due date.** Due date = last service date + interval months. Month-end dates are clamped to the last valid day of the target month.
3. **Show status.** Sorted by next due date:
   - **Overdue** — due date is before today.
   - **Due soon** — due date is today or within the next 30 days.
   - **OK** — more than 30 days away.
4. **Summarize the bench.** Show total items, overdue count, and due-soon count.
5. **Filter.** All / Watches / Cameras, with `aria-pressed` state.
6. **Log a service.** "Mark serviced today" sets the last service date to today and recalculates the status.
7. **Remove an item.** Asks for confirmation before deleting.
8. **Persist.** Save to `localStorage` under `bench-book-items-v1`; reload restores the bench.
9. **Handle failure gracefully.**
   - Invalid or empty name: inline error, nothing saved.
   - Future last-service date: inline error.
   - Non-numeric or out-of-range interval: inline error.
   - Corrupt saved data: start with an empty bench and announce it.
   - Storage unavailable or full: keep the in-memory list and announce that saving failed.
10. **Export a calendar.** Download one all-day `.ics` event per item, using the next due date as the event date. Events are sorted by due date, include the item name and service details, and escape user text. The export always includes all items, regardless of the active filter.
11. **Provide examples.** A "Load examples" button adds three sample items so a new user can see all three statuses.

## What the MVP does not do

- No accounts, login, sync, or multi-device storage.
- No server, database, or API.
- No notifications, email, or two-way calendar sync. The `.ics` export is a one-way download.
- No editing of an existing item's name, type, date, interval, or note. Remove and re-add instead.
- No photos, receipts, cost tracking, or repair history beyond the last service date.
- No CSV import/export, spreadsheet export, or printing.
- No LLM or AI feature. Nothing is sent over the network.
- No deployment or hosting. It runs locally only.
- No framework, bundler, package manager, or container.

## How a user runs it

Prerequisites: a modern browser; Python 3 is optional but recommended for serving.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000/>.

Directly opening `index.html` also works in most browsers. The local server is recommended because it gives `localStorage` a stable origin.

## Language and framework

Plain **HTML, CSS, and JavaScript**. No dependencies, no CDN, no build step. The app is four files at the repository root:

- `index.html` — semantic page structure, form, list container, live regions.
- `style.css` — rustic workbench theme, responsive layout, visible focus.
- `tracker-core.js` — pure date, status, validation, and calendar-generation logic shared by the page and the tests.
- `script.js` — DOM wiring, form handling, rendering, downloading, and `localStorage`.

This keeps setup to "serve the folder" and makes the whole tool easy to audit.

## Tests

`tests/tracker-core.test.js` uses Node's built-in test runner and covers date parsing, month-end clamping, status boundaries, validation, saved-row filtering, and `.ics` generation. It needs no package installation:

```sh
node --test
```

## Data shape

```js
{
  id: "uuid-or-fallback",
  name: "Olympus OM-1",
  type: "camera",            // "watch" | "camera"
  lastService: "2024-03-01", // YYYY-MM-DD
  intervalMonths: 24,
  notes: "CLA by previous owner"
}
```

The whole array is stored as one JSON value under the `localStorage` key `bench-book-items-v1`. It is scoped to the browser and origin, so there is no server copy and no sync. Clearing site data removes it.

Dates are treated as calendar dates in UTC for predictable arithmetic, and displayed with `Intl.DateTimeFormat` in UTC so the day does not shift.

## Success criteria

- Adding a valid item updates the list, summary, and storage without a reload.
- A 24-month interval on `2024-03-01` produces `2026-03-01`.
- Statuses match the 30-day rule at the boundaries (0 days, 30 days, 31 days, negative days).
- Filter buttons show only the matching type and expose the pressed state.
- Marking serviced changes the last-service date to today and the status recalculates.
- An empty or future date, bad interval, and empty name are rejected with visible, announced errors.
- Exporting produces a valid `VCALENDAR` with one all-day `VEVENT` per item, sorted by due date, and downloads a `.ics` file.
- Exporting an empty bench shows a message and downloads nothing.
- Reloading restores the saved bench.
- The layout works at 360 px and 1280 px widths, and every action is reachable by keyboard with a visible focus ring.
- No console errors and no network requests after the page loads.
- `node --test` passes, and CI stays green.

## Feedback loop (Checkpoint 3)

An outside tester follows this README from a fresh clone. Their feedback is recorded as a GitHub issue using the tester feedback form. A fix is made on a branch, opened as a PR, and the PR description closes the issue. If the feedback is declined, the issue gets a written reason instead.
