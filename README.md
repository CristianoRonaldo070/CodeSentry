# CodeSentry

**Write Better. Build Safer.**

CodeSentry is a stateless full-stack static code quality and security analysis platform. Developers can paste source code or upload files to run real static analyzers, inspect normalized findings, compare recommended fixes side-by-side, track recent results in browser LocalStorage, and export JSON or PDF reports.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons, Recharts, CodeMirror 6, jsPDF, and React Three Fiber / Three.js for the 3D shield loading experience (with automatic CSS fallback and `prefers-reduced-motion` support).
- **Backend (`backend/`)**: Python 3.11+, FastAPI, Pydantic v2, Uvicorn, Pytest, and an isolated Node/ESLint runtime (`backend/tools-js/`).
- **Storage**: **No database.** Analysis history, settings, and theme preferences live strictly in browser `localStorage` (`codesentry:history:v1`, `codesentry:settings:v1`). The backend never persists uploaded source files or user projects.

### Static Analysis Engine & Language Coverage

| Language | Native Tools | Supplemental Checks | Availability Notes |
|---|---|---|---|
| **Python** | Ruff, Bandit, Radon, Python `ast` | Security heuristics, Duplicate detection | Full support (`ruff`, `bandit`, `radon` included in `backend/requirements.txt`) |
| **JavaScript** | ESLint 9 + `eslint-plugin-security` | Security heuristics, Duplicate detection | Standard support via isolated `backend/tools-js/` |
| **TypeScript** | ESLint 9 + `@typescript-eslint` + `eslint-plugin-security` | Security heuristics, Duplicate detection | Single-file AST/lint/security; cross-file type-checking is out of scope |
| **Java** | PMD (when installed on host PATH) | Security heuristics, Duplicate detection, Line metrics | Reports partial coverage when `pmd` is unavailable |
| **C / C++** | cppcheck (when installed on host PATH) | Security heuristics, Duplicate detection, Line metrics | Reports partial coverage when `cppcheck` is unavailable |

Heuristic checks are always tagged with `is_heuristic: true` and `analyzer_source: "codesentry-security-heuristics"` so they are never confused with compiler or AST analyzer results.

---

## Deterministic Quality Score (`v1.0.0`)

Scores (`0–100`, Grade `A`–`F`) are calculated deterministically without AI:

- Base score: `100`
- Severity deductions (capped per tier):
  - Critical: `-18` each (max `-60`)
  - High: `-10` each (max `-40`)
  - Medium: `-5` each (max `-25`)
  - Low: `-2` each (max `-15`)
  - Info: `-0.5` each (max `-5`)
- Complexity deduction (when McCabe complexity is available): `min(15, (max_complexity - 10) * 1.5)` for `max_complexity > 10`
- Maintainability deduction (when Radon MI is available): `min(10, (65 - maintainability_index) * 0.3)` for `MI < 65`
- Duplication deduction: `min(12, duplicate_blocks_count * 4)`

Unavailable analyzers are reported explicitly in `unavailable_checks` and `warnings` — missing tools are never counted as passed checks.

---

## Security Safeguards

- Submitted source code is **never executed** (`eval()`, `exec()`, or running user code is prohibited).
- Subprocesses invoke explicitly resolved analyzer paths with argument lists (`shell=False`), execution timeouts, and bounded output sizes.
- Request payload (`512 KB`), source code (`256 KB`), line count (`5,000` lines), filename characters, and language extensions are validated strictly.
- Each analysis runs inside an isolated temporary directory that is deleted in a `finally` block.
- Detected secret literals are redacted in output snippets and descriptions.
- Internal stack traces are never exposed to API clients.

---

## Local Setup & Running

### 1. Backend Setup (`http://localhost:8000`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt

# Install isolated ESLint runtime for JS/TS analysis
cd tools-js
npm install --no-audit --no-fund
cd ..

# Copy environment template
copy .env.example .env

# Start API server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend Setup (`http://localhost:5173`)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Optional Local AI Mentor (Ollama)

AI explanations are **disabled by default** (`OLLAMA_ENABLED=false`). CodeSentry's static analysis, metrics, and scoring work completely without AI.

To enable local explanations for individual findings:

1. Install and start [Ollama](https://ollama.com/) locally and pull a model (e.g., `ollama pull qwen3:4b`).
2. Update `backend/.env`:
   ```env
   OLLAMA_ENABLED=true
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   OLLAMA_MODEL=qwen3:4b
   ```
3. Only the selected finding metadata and redacted snippet are sent to the backend `POST /api/explain` route; the Ollama endpoint is never exposed to the browser.

---

## Testing

### Backend Tests (Pytest)

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

### Frontend Build & Tests (Vitest)

```powershell
cd frontend
npm run build
npm test
```

---

## API Endpoints

- `GET /api/health` — API health, version, tool availability, and Ollama availability
- `GET /api/analyzers` — Supported languages, tool versions, coverage levels, and missing dependencies
- `GET /api/rules` — Catalog of documented static analysis and heuristic rules
- `POST /api/analyze` — Run static analysis on submitted source code
- `GET /api/analyze/{analysis_id}` — Fetch a recent result from the bounded transient in-memory cache
- `POST /api/explain` — Request an optional local Ollama explanation for a selected finding

---

## Docker (Backend API)

A non-root backend container definition and compose file are provided:

```powershell
docker compose up --build
```

---

## Deploying to Vercel (Single Unified Project)

A unified single-project Vercel configuration is included at the repository root:

- [vercel.json](vercel.json): Builds `frontend/` into `frontend/dist`, routes `/api/*` to [api/index.py](api/index.py) (FastAPI), and rewrites all non-API routes to `/index.html`.
- [requirements.txt](requirements.txt): Installs FastAPI and Python static analyzers (`ruff`, `bandit`, `radon`) for the serverless `/api/*` function.
- **Same-origin API**: In production builds, the frontend automatically calls same-origin `/api/*` when `VITE_API_BASE_URL` is unset (no cross-origin CORS issues).

### Vercel Dashboard Setup

1. Click **Add New Project** and import `CristianoRonaldo070/CodeSentry`.
2. Keep **Root Directory** as `.` (repository root) and **Framework Preset** as **Other** (the root `vercel.json` handles the build and output directory).
3. Optional Environment Variables:
   - `ENVIRONMENT` = `production`
   - `OLLAMA_ENABLED` = `false`
4. Click **Deploy**.

> *Note*: Vercel's Python Serverless runtime does not include Node.js (`eslint` in `backend/tools-js/`), `cppcheck`, or `pmd`, so those will accurately appear as unavailable on Vercel while Python (`ruff`, `bandit`, `radon`, `python-ast`), security heuristics, and duplicate detection run natively. For full multi-language native analyzer support, deploy `backend/Dockerfile` to a container host and set `VITE_API_BASE_URL` to its URL.
