# Pace Buddy

Pace Buddy is a lightweight single-page web app for runners. Give it a distance and a time and it shows your average pace per mile and per kilometer; give it a distance and a target pace and it shows your finish time. Either way you get a table of even-pace splits.

The site is plain HTML, CSS and JavaScript: no build step and no runtime dependencies. The live site runs on Cloudflare Pages.

## Features

- **Two modes** – *Find my pace* (distance + time) and *Find my finish time* (distance + target pace per mile or per km).
- **Flexible distance input** – Meters, kilometers, or miles.
- **Phone-friendly time entry** – Separate hours, minutes, and seconds fields that open the numeric keypad. Blank fields count as zero.
- **Live results** – The answer updates as you type. The Calculate button explains what is missing or out of range.
- **Splits** – A collapsible table of elapsed time at every mile or km, ending with the final partial split.
- **Quick distance reference** – Common race distances; click one to fill it in.
- **Dark and light themes** – Follows your system on first visit; the toggle overrides it.
- **Remembers your choices** – Mode, units, and theme are kept in `localStorage` on your device. Nothing is sent anywhere.

## Input limits

- Distance: 1 meter to 1,000 km, plain decimal numbers only.
- Time: up to 99:59:59. Minutes and seconds must be 0–59.
- Target pace: up to 59:59 per mile or km.
- Splits table: first 200 rows.

## Project structure

- `public/` – Everything that is published.
  - `index.html` – Page markup.
  - `styles.css` – Styling for both themes.
  - `pace-utils.js` – Pure maths and input validation. No DOM access; shared by the page and the unit tests.
  - `app.js` – Browser UI: reads the form, renders results, saves preferences.
  - `theme.js` – Applies the saved theme before first paint.
  - `404.html` – Shown (with a real 404 status) for any address that does not exist.
  - `_headers` – Security headers applied by Cloudflare Pages (Content-Security-Policy and friends).
- `tests/unit/` – Unit tests for `pace-utils.js` using Node's built-in test runner.
- `tests/e2e/` – Browser tests (Playwright) and the small local server they run against.

## Running it locally

Open `public/index.html` directly in a browser, or serve it with the same security headers as the live site:

```bash
npm run serve   # http://127.0.0.1:4173
```

## Tests

```bash
npm test            # unit tests, nothing to install (Node 20+)

npm install         # one time, for the browser tests
npx playwright install chromium
npm run test:e2e    # browser tests at desktop and phone sizes
```

GitHub Actions runs both on every push to `main` and every pull request.

## Deploying

Cloudflare Pages publishes the `public/` folder. In the Pages project settings the **build output directory must be `public`** and the build command stays empty. Merging to `main` deploys.

## Security notes

- The page loads only its own files. The Content-Security-Policy in `public/_headers` blocks inline scripts, third-party resources, and framing by other sites.
- User input is only ever written to the page as text, never as HTML.
- Saved preferences are checked against the known options before use.
