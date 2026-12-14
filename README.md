# Cyber Incident Report Manager

A cyber threat and vulnerability monitoring platform that collects intelligence, checks it against an organization's technology inventory, and helps security teams track relevant findings through review and remediation.

## Vulnerability workflow

```mermaid
flowchart LR
    NVD[ NVD publishes CVE ] --> API[NVD API]
    API --> COLLECT[Python collector / scheduled sync]
    COLLECT --> STORE[(PostgreSQL: vulnerability records)]
    STORE --> ENGINE[Impact Radar: product and version matching]
    INVENTORY[Organization technology inventory] --> ENGINE
    ENGINE -->|No relevant match| REVIEW[Record result and audit]
    ENGINE -->|Relevant / high impact match| QUEUE[Review queue and product grouping]
    QUEUE --> REPORT[Generate CVE report]
    REPORT --> JIRA[Create Jira issue and attach report]
    JIRA --> TRACK[Track Jira push history]
    UI[React + Vite web dashboard] <-->|REST API| APIBACK[Python FastAPI backend]
    APIBACK --> COLLECT
    APIBACK --> STORE
    APIBACK --> ENGINE
    APIBACK --> JIRA
```

The background automation syncs NVD CVEs, scans them against the configured company profile and technology inventory, and marks relevant findings for review. The current scheduler groups qualifying CVEs by product and can publish a Jira issue for each group; it also records push history and generates individual CVE PDF reports for attachments. Findings that do not meet the impact threshold are recorded without an automated Jira push. The Jira publisher also supports manual publishing.

## Image generation prompt

Use this prompt with an image generation tool to create a clear architecture infographic for the project:

> Create a polished, wide 16:9 cybersecurity workflow infographic titled “Vulnerability Intelligence to Jira Remediation.” Show a left-to-right process: (1) NVD publishes a new CVE, with an NVD database/cloud icon; (2) NVD REST API delivers CVE data to a Python backend collector and scheduled sync; (3) the backend stores vulnerability records in PostgreSQL; (4) an “Impact Radar / Matching Engine” compares CVE affected products and version ranges with an “Organization Technology Inventory”; (5) show two outcomes: “No relevant match” goes to an audit log, while “Relevant / high impact match” goes to a security review queue and product grouping; (6) generate a CVE PDF report; (7) publish a Jira issue with the report attached; and (8) show Jira ticket status and push history returning to the dashboard. Place a React + Vite web dashboard above or below the flow and connect it bidirectionally to the Python FastAPI REST API. Label the major technologies: Python, FastAPI REST API, NVD API, PostgreSQL, React + Vite, Jira. Use clear arrows, short readable labels, strong visual hierarchy, dark navy background with restrained cyan and amber highlights, professional enterprise security style, clean vector shapes, and generous spacing. Make all text legible and spell every label exactly as provided. Do not invent Next.js: this repository currently uses React + Vite.

## Features

- NVD CVE collection and vulnerability database
- Scheduled automation and manual NVD sync
- Impact scoring and product/version matching against a company technology inventory
- Manual review queue, audit logs, dashboards, and reporting
- CVE report generation and product based grouping
- Jira issue publishing, attachment upload, and push history
- Incident intelligence collection and analysis features

## Technology

- **Backend:** Python, FastAPI, SQLAlchemy, REST API
- **Frontend:** React 19, Vite, JavaScript
- **Database:** PostgreSQL
- **External integrations:** NVD CVE API, Jira REST API

> The current frontend is React + Vite, not Next.js. Update the frontend implementation before describing this repository as a Next.js application.

## Repository layout

```text
backend/
  main.py                    FastAPI application and REST endpoints
  automation_scheduler.py    Scheduled collection, matching, and Jira workflow
  analyzer.py                Impact and threat analysis
  version_engine.py          Product and version matching
  jira_publisher.py          Jira issue and attachment integration
  collectors/                NVD and RSS collectors
  requirements.txt
frontend/
  src/                       React application and dashboard pages
  package.json
```

## Setup

### Requirements

- Python 3.10 or newer
- Node.js and npm
- PostgreSQL
- NVD API key (optional, but recommended for higher API request limits)
- Jira Cloud credentials for Jira publishing

### Configure environment

Create `backend/.env` with the values needed for your environment:

```env
DB_USER=postgres
DB_PASSWORD=your_database_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=cyber_monitor

NVD_API_KEY=your_nvd_api_key

JIRA_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-jira-account-email
JIRA_API_TOKEN=your-jira-api-token
```

Create the PostgreSQL database named in `DB_NAME` before starting the backend. Do not commit credentials or API tokens to source control.

### Install dependencies

```powershell
cd backend
python -m venv .venv
\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

In a second terminal:

```powershell
cd frontend
npm install
```

### Run locally

Start the API from the backend directory:

```powershell
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Start the frontend in another terminal:

```powershell
cd frontend
npm run dev
```

The frontend is served by Vite (usually at `http://localhost:5173`). The API is at `http://localhost:8000`; interactive API documentation is available at `http://localhost:8000/docs`.

## Automation notes

The FastAPI startup handler starts the background automation scheduler. The scheduler runs on a three-hour cycle by default and the application exposes endpoints to inspect its status, change its interval, and trigger a run. The automated Jira workflow only publishes qualifying, high-impact CVEs and groups them by product. Review and configure Jira project and issue fields for your Jira instance before publishing.

## Frontend scripts

Run these from `frontend/`:

```bash
npm run dev      # Local development server
npm run build    # Production build
npm run lint     # ESLint
npm run preview  # Preview production build
```
