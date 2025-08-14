# Learn Logger

A personal learning journal that lets you:
- Log what you learn (skills, tools, libraries, frameworks, concepts, projects)
- Track time spent per entry
- Visualize your learning pace by week or month
- Set a weekly goal and see streaks
- See last-30/60/90-day breakdown by type (donut)
- Export to JSON/CSV and Import from JSON with dry-run and duplicate safety

## Project structure

```
/app
├── backend/         # FastAPI backend
├── frontend/        # React (CRA+CRACO) frontend with Tailwind + shadcn/ui
├── tests/
├── scripts/
└── README.md
```

Backend and frontend communicate via environment variables and Kubernetes ingress rules in the hosted environment. For local development, see the setup below.

## 1) Clone or Download

Recommended (GitHub):
```
# On GitHub: create a repository and push this folder (or use Emergent “Save to GitHub”).
# Then on your machine:

git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
```

Or download the ZIP from Emergent and extract it to a folder.

## 2) Local setup

Prerequisites:
- Node.js 18+ and Yarn
- Python 3.10+
- Local MongoDB (e.g., mongodb://localhost:27017)

### One-command local run (dev.sh)

On macOS/Linux:
```
chmod +x scripts/dev.sh
./scripts/dev.sh
```
- Starts backend on http://localhost:8001 and frontend on http://localhost:3000
- Creates backend/.env and frontend/.env if absent
- Logs at .dev/backend.log and .dev/frontend.log
- Stop with Ctrl+C

On Windows (PowerShell/CMD): run the manual steps below, or use Git Bash to run dev.sh.

### Backend (FastAPI)

1. Create virtual env and install deps
```
cd backend
python -m venv .venv && source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

2. Create .env for local dev (if not already present):
```
# backend/.env
MONGO_URL="mongodb://localhost:27017"
DB_NAME="learn_logger_local"
CORS_ORIGINS="*"
```

3. Run the API locally (port 8001):
```
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

API will be available at:
- http://localhost:8001/api/
- http://localhost:8001/api/entries
- http://localhost:8001/api/entries/weekly-stats?weeks=12

### Frontend (React)

1. Install dependencies with Yarn
```
cd ../frontend
yarn install
```

2. Configure environment
Create `frontend/.env`:
```
REACT_APP_BACKEND_URL=http://localhost:8001
WDS_SOCKET_PORT=3000
```

3. Run the dev server
```
yarn start
```
Frontend should open on http://localhost:3000 and call the backend at http://localhost:8001 (note: all backend routes are under /api).

## 3) Usage highlights

- Add entries with title, type, date, tags, minutes, notes.
- “Your pace” panel shows Weekly (last 24 weeks from backend stats) or Monthly (last 12 months computed locally).
- Insights includes:
  - Weekly goal with progress bar
  - Current/Best streaks (weeks meeting/exceeding your goal)
  - Donut of last 30/60/90 days minutes by type
  - Export JSON/CSV
  - Import JSON with Dry run preview and duplicate detection

### Import JSON format
Accepts either an array of entries or an object `{ entries: [...] }`.

Example:
```
[
  {"title":"Read docs","type":"Concept","date":"2025-08-14T12:00:00Z","tags":["docs"],"timeSpentMinutes":30,"notes":"Good notes"},
  {"title":"Practice","type":"Skill","date":"2025-08-12T09:00:00Z","tags":"js, arrays","timeSpentMinutes":45,"notes":"Exercises"}
]
```

Duplicate signature = lowercased(title) + type + day (YYYY-MM-DD) + minutes.

## 4) Tech notes

- Frontend uses shadcn/ui components in `src/components/ui/` and Tailwind styles in `src/index.css` and `src/App.css`.
- CRACO alias `@` → `src` via `frontend/craco.config.js`.
- Backend uses Pydantic models and Motor for MongoDB.
- All backend endpoints are prefixed with `/api`.
- Mongo ObjectIDs are not used; UUID strings are used for `id`.

## 5) Running tests

You can exercise endpoints with curl:
```
# Health
curl http://localhost:8001/api/

# Create entry
curl -X POST http://localhost:8001/api/entries -H 'Content-Type: application/json' \
  -d '{"title":"Local Test","type":"Skill","date":"2025-08-14T00:00:00Z","tags":["local"],"timeSpentMinutes":20,"notes":"ok"}'

# List entries
curl http://localhost:8001/api/entries

# Weekly stats
curl "http://localhost:8001/api/entries/weekly-stats?weeks=12"
```

## 6) Deploy/GitHub

- In Emergent, use “Save to GitHub” to push the entire `/app` to your repo.
- Commit the whole folder; both `frontend/` and `backend/` are needed.

## 7) Environment parity

Hosted environment rules (for reference):
- Frontend must use `REACT_APP_BACKEND_URL` env var and call routes with `/api` prefix.
- Backend must use `MONGO_URL` and `DB_NAME` from `backend/.env`.
- Backend listens on port 8001.

That’s it—happy learning!