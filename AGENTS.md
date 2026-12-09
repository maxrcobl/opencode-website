# AGENTS.md — Instructions and Constraints

These are the constraints given to the AI coding agent for this repository. Keep the project small enough to explain in two minutes.

## Scope

Bench Book is a local service tracker for hobbyist watch and camera collectors. It does one thing: record each item's last service date and interval, then show what is due, due soon, or overdue. It can also download those due dates as a one-way `.ics` calendar file.

Do not add features outside `SPEC.md` without asking first. In particular: no accounts, sync, notifications, costs, photos, editing flow, CSV import/export, or hosting.

## Stack

- Plain HTML, CSS, and JavaScript.
- No frameworks, package managers, CDNs, build steps, or downloaded fonts.
- No network requests at runtime. The app must work offline after the files load.
- No LLM integration, so no `MODEL_URL` or API keys are needed. If one is ever added, read its address from a setting such as `MODEL_URL` and commit only `.env.example` with placeholders.

## Privacy and secrets

- Never commit API keys, tokens, passwords, or `.env` files.
- All user data stays in the browser's `localStorage` under `bench-book-items-v1`.
- Do not add analytics, tracking pixels, or third-party scripts.

## Accessibility and responsiveness

- Semantic HTML with a single `h1`, labelled sections, form labels, and a skip link.
- The form must work with the keyboard alone.
- Every action needs a visible `:focus-visible` outline.
- Status must be conveyed by text, not colour alone.
- Announce form errors and list changes with live regions.
- Layout must work at 360 px and 1280 px widths.
- Respect `prefers-reduced-motion` if any animation is added.

## Code quality

- `script.js` must not inject user text with `innerHTML`; build nodes with `createElement` or `textContent`.
- Keep pure date, status, validation, and calendar-generation logic in `tracker-core.js` so it can be tested in Node without a DOM.
- Add or update tests in `tests/` whenever that logic changes, and run `node --test`.
- Validate all user input at the boundary. Reject future service dates and intervals outside 1–120 months.
- Do not let a bad date roll over to the wrong month; clamp to the last valid day.
- Catch `localStorage` read/write errors. The app must not crash when storage is unavailable.
- No console errors or warnings during normal use.
- Keep functions small and named for what they do.

## Local only

- Serve on `127.0.0.1` only. Do not deploy or expose the app.
- There is no container build; the app is static files.
- For manual testing, start a local server and stop it when done.

## Git workflow

- Work on a branch; merge to `main` through a pull request.
- Use descriptive commit messages, for example `feat: add service-due calculation`.
- Keep docs and implementation in separate PRs when practical.
- Do not commit generated files, editor leftovers, or test screenshots that are not needed by the README.
- Keep CI green. `.github/workflows/ci.yml` checks required files, JavaScript syntax, unit tests, forbidden external assets, tracked `.env` files, and a local-server smoke test on every pull request and push to `main`.

## Docs

- `README.md` must contain the scope sentence, prerequisites, exact run commands, a usage example, and settings.
- `SPEC.md` owns the MVP boundary.
- Update the README whenever behaviour or commands change.
- `.gitignore` must include `.env`, `node_modules/`, `.DS_Store`, virtual environments, and build output.
