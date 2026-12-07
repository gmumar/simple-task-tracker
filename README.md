# Simple Work Tracker

<img src="public/screenshots/main-view.png" alt="Work Tracker Main View" width="100%" />

A simple tracker, that helps at review time. Track your tasks and mark them as Win, Lose, Cancelled or Complete. At review time uses the stats to generate bullet points for your review.

Fully vibe coded!


## ✨ Features

Track your tasks week by week and mark them Win, Lose, Cancelled or Complete. At review time, use Stats to copy bullet points. Behind that, an optional L6 layer turns tasks into promotion evidence.

- **Week** (calendar icon): the five status rows, the `+` button (or `n`) to add a task, `←`/`→` to change week. Click a card to edit it. A line under the week title shows L6 progress (supporters, dimensions this quarter, things to fix) and links to it on Stats.
- **Task form**: title and details as before. Under them, optional `+ Project`, `+ Impact`, `+ Who saw it`, `+ L6 & Leadership Principles`, `+ Docs & links`, `+ Write-up` (and `+ Lessons` on a Lose). One button saves it all.
- **Nudges on the card**: a Win with no number shows `+ Add impact`; a Lose shows `+ Add lessons`. Cards show the impact, project, and counts of tags, people and links.
- **Stats** (chart icon): outcomes for any date range. Click a number to see the tasks and copy them as review bullets, with impacts included. Below that, **Toward L6**: cards for L6+ supporters, L6 dimensions, key Leadership Principles and "needs attention". Click any card for details; each item opens the task where it can be fixed. **Write promo doc** exports for the same dates. Project cards open each project (scope approval, evidence, people).
- **Inbox** (tray icon, top right): work your local collectors found. Add it as a task, attach it to one, or dismiss it. When there are new items, a banner shows on the week.
- **Safety**: daily backups (last 30 days plus one per month) in `backups/`, a backup before every migration and import, and validated imports.

### Guardrails

- Everything stays on this machine. `*.sqlite*`, `backups/`, `exports/` and `src/collectors/private/` are git-ignored.
- No external AI or network calls with work content. Exports are built from templates.
- Employer-specific collectors go in `src/collectors/private/` (see `src/collectors/sample.mjs` for the interface).

## 🚀 Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Database**: SQLite (via `better-sqlite3`)
- **Animations**: Framer Motion
- **Styling**: Vanilla CSS (Modules) with a custom Design System
- **Icons**: Lucide React
- **Date Logic**: date-fns

## 🛠️ Getting Started

### Prerequisites

- Node.js 18.x or later
- npm or yarn

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/gmumar/simple-task-tracker.git
   cd simple-task-tracker
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the development server:
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## 📂 Project Structure

- `/src/app`: pages (week, stats, projects, people; old L6 links redirect to week or stats) and the database import/export routes.
- `/src/actions`: server actions, one file per area.
- `/src/components`: UI: the app shell, week board, task form and shared pieces.
- `/src/lib`: database, migrations, backups, validation and shared rules.
- `/src/collectors`: inbox collector plugins.
- `/scripts`: acceptance checks and sample data.
- `/public`: Static assets.

## 💾 Database Management

All data lives in a local `work-tracker.sqlite` file (override with `WORK_TRACKER_DB=/path/to/file.sqlite`). Schema migrations run at startup and back up the database first.

- **Top-right buttons**: export the database, import a database. Imports are checked (SQLite header, integrity, expected tables), the current file is backed up, then swapped in atomically.
- **Sample data**: `WORK_TRACKER_DB=/tmp/demo.sqlite npm run seed:sample` fills a fresh database with fictional entries.
- **Checks**: `npm run test:acceptance` runs the spec's acceptance criteria against a throwaway database.

## 📄 License

MIT

---

Built with 🌌 by [Antigravity](https://github.com/features/copilot)
