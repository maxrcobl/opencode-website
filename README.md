# Bench Book

[![CI](https://github.com/maxrcobl/opencode-website/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/maxrcobl/opencode-website/actions/workflows/ci.yml)

**Scope:** Hobbyist watch and camera collectors waste time remembering when each piece was last serviced. The smallest version is one screen that records each item's last service date and interval, then shows what is due, due soon, or overdue.

Bench Book is a small, local-only service tracker for a shelf of mechanical watches and film cameras. Add each item once, log when it was last serviced, and the page keeps the next due date in view.

![Bench Book with three example items](docs/screenshot.png)

## What it does

- Add a watch or camera with a last-service date and service interval in months.
- See every item sorted by the next due date.
- See which items are **overdue**, **due soon** (within 30 days), or **OK**.
- Filter the bench by watches or cameras.
- Mark an item as serviced today, or remove it.
- Export every next due date as a one-way `.ics` calendar file.
- Keep everything in the browser with `localStorage`; no account, server, or network request.

## Prerequisites

- A modern browser (Chrome, Edge, Firefox, or Safari).
- Python 3 only if you want to serve the page over local HTTP. The app has no build step and no package dependencies.

## Run it

From the repository root:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/> in your browser. Stop the server with `Ctrl+C`.

Opening `index.html` directly also works in most browsers, but a local server gives `localStorage` a stable origin and is the recommended path.

There is no container build. The whole app is static files, so serving the folder is enough.

## Use it

1. Under **Add gear**, enter a name (for example `Olympus OM-1`), choose Watch or Camera, pick the last service date, and set the interval in months.
2. Select **Add to bench**.
3. The item appears under **Your bench** with its next due date and status.
4. Select **Export calendar (.ics)** to download one all-day calendar event per item. Import that file into your calendar app. The export always includes all items, even when a filter is active, and it does not change the saved bench.

Example: a camera last serviced on `2024-03-01` with a 24-month interval is due on `2026-03-01`. If today is `2026-02-15`, it shows **Due soon**. If today is `2026-03-02`, it shows **Overdue** by 1 day.

Use **Load examples** to fill the bench with three sample items and try the statuses immediately.

## Settings

None. There is no `MODEL_URL`, API key, or `.env` file. All data stays in this browser under the `bench-book-items-v1` storage key.

Clearing the site's browser data also clears the bench.

## Where data lives

The bench is a JSON array in `localStorage` under the key `bench-book-items-v1`. Each item is stored like this:

```json
{
  "id": "uuid-or-fallback",
  "name": "Olympus OM-1",
  "type": "camera",
  "lastService": "2024-03-01",
  "intervalMonths": 24,
  "notes": "CLA by previous owner"
}
```

That data stays in this browser and origin. There is no database, account, or sync. Clearing site data deletes it. The `.ics` export reads the same array and writes a calendar file; it does not modify storage.

## Project docs

- [SPEC.md](SPEC.md) — what the MVP does, what it leaves out, and how it is built.
- [AGENTS.md](AGENTS.md) — the constraints given to the AI coding agent.

## Development

The app is plain HTML, CSS, and JavaScript with no dependencies, so there is nothing to install or compile. Edit `index.html`, `style.css`, `tracker-core.js`, or `script.js`, then reload the page.

`tracker-core.js` holds the pure date, status, validation, and calendar-generation logic. Run the unit tests with Node's built-in test runner:

```sh
node --test
```

CI runs on every pull request and push to `main`: required-file checks, `node --check`, `node --test`, an external-asset check, and a local-server smoke test.

## Feedback

Found a bug or a confusing step? Open an issue with the tester feedback form. Include what you expected, what happened, and which browser you used.
