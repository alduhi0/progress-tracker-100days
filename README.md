# 100-Day Challenge Tracker

A full-stack web app for planning and tracking daily tasks over a 100-day challenge, split into 10 stages of 10 days. Each stage has its own name and colour, so progress is visible on one 10 × 10 grid. The interface is available in German, English and Arabic, including a right-to-left layout.

**[▶ Live demo](https://alduhi0.github.io/progress-tracker-100days/)** (sample data, no sign-up) · [العربية](README.ar.md)

![Landing page](docs/screenshots/landing.png)

## Features

- One goal, recurring daily tasks and one-off tasks, with ready-made plans to start from
- Dashboard with overall, daily, weekly and monthly completion, plus streaks
- Export of the statistics as a PDF report
- Several user accounts, each with its own challenge
- Passwords hashed with scrypt and a unique salt, one-time recovery codes, HttpOnly session cookies
- Light and dark theme, responsive layout for phones
- Daily reminder for unfinished tasks while the app is open

| Today | 100-day map |
| --- | --- |
| ![Today view](docs/screenshots/today.png) | ![100-day map](docs/screenshots/segments.png) |

| Statistics | Arabic, dark, on a phone |
| --- | --- |
| ![Statistics](docs/screenshots/stats.png) | <img src="docs/screenshots/mobile-dark.png" alt="Arabic interface in dark mode on a phone" width="260"> |

## Tech stack

| Part | Technology |
| --- | --- |
| Back end | Node.js, Express |
| Database | SQLite (built-in `node:sqlite`) |
| Front end | HTML, CSS, JavaScript without a framework |
| Charts and PDF | Chart.js, html2canvas, jsPDF |

## Run it locally

Requires Node.js 22.13 or newer.

```
npm install
npm start
```

Open http://localhost:3000. Data is stored in `data/tracker.db` on your machine and is not part of this repository.

To try the interface with sample data only:

```
npm run demo
```

Open http://localhost:4000.

## Project structure

```
server.js     REST API and static files
db/           schema, migrations, accounts and sessions
public/       front end
demo/         browser-only replacement for the API, used by the demo
scripts/      builds and serves the demo
docs/         generated demo (GitHub Pages) and screenshots
```

After changing the front end, run `npm run build:demo` to update the demo.

## Kurzbeschreibung (Deutsch)

Full-Stack-Webanwendung zur Planung und Auswertung täglicher Aufgaben über 100 Tage: Mehrbenutzersystem mit Login, Statistik-Dashboard, PDF-Export und Oberfläche in drei Sprachen (Deutsch, Englisch, Arabisch).

## Font

[Readex Pro](https://github.com/ThomasJockin/readexpro) is bundled under the SIL Open Font License, see `public/fonts/OFL.txt`.
