# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.15.4] - 2026-12-10

### Added
- **Legend on each PDF floor-plan page** (`utilization.html`) - Every floor plan page now carries the same legend row as the on-page legend: a "Seat type" group with slate shape glyphs (rounded square office, circle cubicle, triangle mini cubicle) and a "Status" group with hollow colored rings (assigned, open, double-booked), drawn above the map in pdfkit vectors.

### Changed
- **Floor-plan stat line** (`utilization.html`) - The stat line under each map title now shows only "N assigned · M open"; the "shape = seat type ... ring color = status" sentence is gone because the new legend explains both encodings.

## [3.15.3] - 2026-12-10

### Fixed
- **PDF floor maps no longer match the webpage render** (`utilization.html`) - The PDF embedded only the bare base PNG (baked-in green seat numbers, no status information) while the webpage draws an SVG overlay on top of the same map. The PDF now draws the same overlay as pdfkit vectors on top of each embedded map: shape = seat type (rounded square office, circle cubicle, triangle mini cubicle), ring color = status (assigned, open, double-booked, duplicate seat), with the light tinted fill and per-plan radii/stroke widths scaled from the plan's viewBox pixels into the image, so rings sit exactly on the baked-in seat numbers. The stat line under each map title explains the encodings. Note: pdfkit has no dash API, so the duplicate-seat ring (dashed gray on the webpage) draws solid gray in the PDF. Verified in a Node harness against the real `floor1-main.png`: rings align with the seat numbers across all three colors and shapes.

## [3.15.2] - 2026-12-10

### Fixed
- **Floor plan images and header logo missing from the PDF** (`utilization.html`) - pages 5-8 rendered the title and stat line but a blank map area, and the header carried no logo. `fetchBytes` returned a `Uint8Array`, but pdfkit's image loader only accepts a `Buffer`, an `ArrayBuffer`, or a data URL; a bare `Uint8Array` fell through to a file-path read and threw, which the callers silently swallowed. `fetchBytes` now returns the raw `ArrayBuffer` from the fetch response. Verified in the Node harness: image XObjects embed, 8 pages, no crash.

## [3.15.1] - 2026-12-10

### Fixed
- **PDF report crash, for real this time** (`utilization.html`) - The 3.15 fix did not work: pdfkit auto-fills `width` on every `.text()` call that does not pass one (unless `lineBreak: false` is given), so the footer and page-number lines were still routed through the line wrapper and still recursed via `pageAdded`. Those lines now pass `lineBreak: false`, which makes pdfkit skip the width auto-fill and draw them directly with no pagination check. Verified against real pdfkit 0.15.1 in a Node harness reproducing the crash: 7 pages, no stack overflow.

## [3.15] - 2026-12-10

### Added
- **In-browser PDF report** (`utilization.html`) - the "PDF report" button in the export bar now builds `cubicle-utilization-report.pdf` entirely in the browser with PDFKit (browser build, loaded from CDN): letter-size pages with a repeating header (logo, title, generated stamp, data source), KPI tiles, section rules, zebra-striped tables, callout boxes, assigned-vs-open area bars, the capacity planner chart, and one page per floor plan, with "Page X of Y" stamped on every page. If generation fails for any reason, it falls back to the browser's print dialog.

### Changed
- **Punctuation cleanup** (repo-wide) - all em dashes replaced with plain hyphens in user-facing text, code comments, and documentation.

### Fixed
- **PDF report crash** (`utilization.html`) - clicking "PDF report" threw `RangeError: Maximum call stack size exceeded` before any PDF was produced. pdfkit's line wrapper paginates text drawn below the bottom page margin, which re-fired the `pageAdded` event, redrew the header, and looped forever on the footer and page-number lines. Those fixed-position footer lines now draw without the `width`/`align` options (measured with `widthOfString` for right alignment). This attempt was insufficient; see 3.15.1 for the fix that works.

## [3.14] - 2026-12-04

### Added
- **Live hiring-rate generator** - `data/hiring-2026.json` (the 2026 actuals, monthly breakdown, peak month), `data/seed-hiring.mjs` (writes `data/hiring-<year>.json` docs to the Firestore `artifacts/{app}/public/data/hiring` collection via a service account - anonymous auth can read but not write), and `.github/workflows/update-hiring.yml` (daily at 6 AM Central / 11:00 UTC, plus manual dispatch from the Actions tab). The utilization page now reads live rates from Firestore; add `hiring-2027.json` next year and the newest is picked up automatically.
- **Source link on live rate** (`utilization.html`) - "Source: Hiring rates & employee status (opens in a new tab)" link to the AquaEmployeeStatus SSRS report now sits under the live hiring-rate line.
- **Pulsating live indicator** (`utilization.html`) - the green live dot pulses while on live data; the amber fallback dot stays solid.

### Changed
- **Planner header** (`utilization.html`) - removed the standalone "Hiring rates & employee status" sentence under the Capacity planner header; the source link now lives in the live-rate box instead.

## [3.13] - 2026-12-04

### Added
- **AquaEmployeeStatus report link** (`utilization.html`) - Under the Capacity Planner header: "Hiring rates & employee status" links to the SSRS report (`aquaerprep/ReportServer … /ITReports/AquaEmployeeStatus`) the planner's hiring numbers come from; opens in a new tab.

### Changed
- **CSV report export** (`utilization.html`) - The full "CSV report" download now ends with a **Capacity planner - how long until we are full?** section (scenario, hiring rate, seat mix, spillover, plan month, per-type full-by runway, out-of-space date, max hires/mo that fits, and the monthly hiring breakdown) instead of the old "Seat-type fit (role vs. current seat kind)" section. It reuses the planner's live inputs, so it matches what is on screen.

## [3.12] - 2026-12-04

### Added
- **Capacity planner - full simulation** (`utilization.html`) - Interactive "how fast do we run out of space?" planner that simulates, month by month, when **offices**, **cubicles**, and **mini cubicles** fill and when the building runs out of seats entirely, with optional spillover into mini cubicles as the last resort:
  - **Five scenario presets** - 2026 actuals, worst case (peak hiring month), steady (hires ≈ departures), hire freeze, and "max that fits" - plus free sliders for monthly hires, monthly departures, and the office / cubicle / mini cubicle **seat mix** (defaults to the actual mix, with a "reset to actual" button) and a plan-through month.
  - **Worked-backwards answer** - the maximum hiring rate (per month and per year) that still has a seat for every new hire through the chosen plan month, shown as over/under vs. the rate set.
  - **Runway KPIs** - open seats today, each seat type's "full by" month, and "out of space by" (red when within the plan horizon).
  - **Open-seats-left chart** - three series (offices, cubicles, mini cubicles) in a colorblind-safe blue/orange/aqua palette, with below-zero shortfall shading, a plan-month marker, crossing dots, and a hover crosshair + per-series tooltip.
  - **Pools table** - capacity / assigned / open / mix / full-by per seat type with a total row.
- **Live hiring-rate feed** (`utilization.html`) - the planner reads the newest yearly hiring doc (hires, departures, monthly breakdown, peak month) from the Firestore collection `artifacts/{app}/public/data/hiring` (read-only; written by an internal generator job), with a live/fallback source indicator. Falls back to baked-in 2026 actuals (61 hires / 25 departures, Jan–Dec monthly) when the collection is empty or unavailable.

### Changed
- **Planner section rebuilt** (`utilization.html`) - the earlier static duration-KPI layout (months-to-full, mini-cubicle buffer) is now the interactive simulation above; the previous KPIs fold into the new runway cards.
- Cleaned up now-unused helper functions from the page.

## [3.11] - 2026-12-04

### Added
- **Capacity planner utilization KPIs** (`utilization.html`) - Three new KPI cards showing the current utilization percentage of **offices**, **cubicles**, and **mini cubicles** (each with an "N of M assigned" sub-line), computed from the per-seat type pools.
- **End-date on duration KPIs** (`utilization.html`) - The "Months → offices + cubicles full", "Months → every desk full", and "Mini cubicles buffer" KPIs now include a projected **month/year** the crunch hits (e.g. "by Mar 2027"); degrades to "no crunch - seats are opening up" when net growth is ≤ 0.
- **Floor-plan seat-type legend** (`utilization.html`) - The floor-plan maps now encode seat **type by shape** (square = office, circle = cubicle, triangle = mini cubicle) with the existing **ring color** encoding status (assigned / open / double-booked), so the seat number stays readable. A legend explains both encodings, and the seat tooltip names the seat type.

### Changed
- **Terminology** (`utilization.html`) - Renamed "cubes" to "cubicles" and "mini-cube" to "mini cubicle(s)" throughout the user-facing text (KPI captions, planner notes, chart/tooltip labels, and CSV export).
- **Font theme block** (`index.html`) - Removed the inline `<style type="text/tailwindcss">` `@theme` block (the `--font-sans` / `--font-display` token overrides).

## [3.10] - 2026-12-02

### Added
- **Cubicle Utilization page** (`utilization.html`) - Added Cubicle Utilization page (utilization.html), live from AQUALocator. Reports stations on the four floor plans, assigned vs. open by area, double-booked seats, shared cubicle spaces, and floor plans with every seat circled by status. Includes "Utilization" nav links in the header (desktop and mobile).

## [3.9] - 2026-09-14

### Added
- **Out of Office Report link** (`index.html`) - Highlighted card at the bottom of the "Find an employee" sidebar panel linking to the daily-updated report at `https://aquadashboard.github.io/`. Placed there so it stays visible on desktop (sticky panel) and appears at the top of the page on mobile. Opens in a new tab, shows an "Updated daily" note, and includes a tooltip.
- **Conference Room Directory & Locations link** (`index.html`) - New header navigation link (between Help and Set Up Webex) pointing to the facility floorplan PDF at `http://www.aqua-aerobic.net/files/aasi_facility_floorplan.pdf`. Opens in a new tab and includes a tooltip: "View the facility floorplan (PDF) with conference room locations."

### Changed
- Shortened the new nav link's visible text from "Conference Room Directory & Locations" to "Conference Rooms" to fit the header; the full description remains in the hover tooltip.

## [3.8] - 2026-07-10

### Added
- **URL search parameter support** (`index.html`) - Visiting `https://aqualocator.github.io/?search=konkol` now pre-fills the search box and automatically shows matching results on page load. Supports any search term (names, titles, departments, etc.). The clear (✕) button also appears correctly when a term is passed via URL.

## [3.7] - 2026-07-10

### Added
- **`employees.json`** - Static JSON export of the Firestore employee database served at `https://aqualocator.github.io/employees.json`. Fields: `name`, `First`, `Last`, `title`, `initials`, `ext`, `dept`, `email`, `responsibilities`. Employees flagged `responsibilities === 'XXX'` or `name === 'N/A'` are excluded. Results sorted by last name.
- **GitHub Actions auto-update** - `.github/workflows/update-employees.yml` refreshes `employees.json` daily at 2:00 AM Central (7:00 AM UTC) by pulling fresh data from Firestore and auto-committing. Can also be triggered manually from the Actions tab at any time.
- **Claude MCP integration** - `lookup_employee` tool added to the `aqua-sql-mcp` MCP server (`\\aqua94\mcp\src\index.js`), allowing Claude to search employees by name, department, or extension using the cached `employees.json`. Cache TTL: 10 minutes.
- **`UpdateAqualocatorJson.md`** - Step-by-step guide for manually refreshing `employees.json` between scheduled runs, either via GitHub Actions (no local tools needed) or by running the Node.js extraction script locally.

## [3.6] - 2026-06-22

### Changed

- Updated app subtitle from "An Aqua employee office locator" to "The Aqua employee directory & location finder"
- Updated `<title>` tag from "AQUALocator - Employee Office Locator" to "AQUALocator - The Aqua Employee Directory & Location Finder"
