# 100-Day Challenge Tracker

A full-stack web app for planning and tracking daily tasks over a 100-day challenge, split into 10 segments of 10 days. The interface is available in English and Arabic, including a right-to-left layout.

**[▶ Live demo](https://alduhi0.github.io/progress-tracker-100days/)** (sample data, no sign-up) · [العربية](README.ar.md)

![Statistics dashboard](docs/screenshots/stats.png)

## Features

- Recurring and one-off tasks for each of the 100 days
- Dashboard with overall, daily, weekly and monthly completion, plus streaks
- Export of the statistics as a PDF report
- Several user accounts, each with its own challenge
- Passwords hashed with scrypt and a unique salt, one-time recovery codes, HttpOnly session cookies
- Daily reminder for unfinished tasks while the app is open

| Today | 100-day map |
| --- | --- |
| ![Today view](docs/screenshots/today.png) | ![100-day map](docs/screenshots/segments.png) |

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

Full-Stack-Webanwendung zur Planung und Auswertung täglicher Aufgaben über 100 Tage: Mehrbenutzersystem mit Login, Statistik-Dashboard, PDF-Export und zweisprachige Oberfläche (Englisch/Arabisch).
