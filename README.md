# SafeRoute AI — Conceptual Prototype

> **CONCEPTUAL PROTOTYPE · SYNTHETIC DATA ONLY**
>
> SafeRoute AI is a simulation-first, AI-assisted emergency dispatch proof of concept.
> It demonstrates weighted-graph routing, signal deduplication, deterministic scoring,
> low-confidence review handling, and mandatory human-in-the-loop dispatch approval on
> a **synthetic city** and **synthetic incidents**. It does **not** connect to real
> emergency services, live 911/phone networks, real sensors, or real citizen data.

---

## Project Structure

```text
VYOM/
├── README.md
├── backend/
│   ├── src/
│   │   ├── api/routes.ts               # REST endpoints & human approval gate routes
│   │   ├── audit/auditLog.ts           # Event audit trail + JSON export
│   │   ├── dispatch/engine.ts          # Unit filtering, Dijkstra shortest-time routing & reroute
│   │   ├── graph/cityGraph.ts          # 54-node synthetic weighted city road graph
│   │   ├── incidents/rules.ts          # Deterministic non-ML confidence & severity rules
│   │   ├── scenario/runner.ts          # Scripted "Warehouse smoke incident" timeline
│   │   ├── signals/ingestion.ts        # 2-source simulated signal ingestion & deduplication
│   │   ├── store/stateManager.ts       # In-memory state coordinator & approval enforcement
│   │   ├── stubs/plannedInterfaces.ts  # Synthetic stubs for out-of-scope STT / CV / MQTT
│   │   ├── types/domain.ts             # Shared domain models
│   │   └── server.ts                   # HTTP + WebSocket live update server
│   └── tests/                          # Vitest backend unit tests (6 files, 19 tests)
└── frontend/
    ├── src/
    │   ├── api/client.ts               # Backend REST client
    │   ├── components/
    │   │   ├── CityMapGraph.tsx        # Interactive 54-node offline SVG city graph
    │   │   ├── HeaderBar.tsx           # Prototype/Synthetic badges, WS state, JSON export
    │   │   ├── IncidentPanel.tsx       # Rankings, route status, Approve/Override/Reject/Review
    │   │   ├── ReviewQueuePanel.tsx    # Low-confidence & false-alarm queue (never auto-dismissed)
    │   │   ├── ScenarioControls.tsx    # Start / Pause / Reset & simulated clock
    │   │   ├── SignalSimulatorModal.tsx# Simulated caller/sensor injector
    │   │   └── TimelineAuditPanel.tsx  # Live event timeline & audit inspector
    │   ├── hooks/useDispatchSocket.ts  # WebSocket live state subscription
    │   └── App.tsx
    └── tests/                          # Vitest + React Testing Library component tests
```

---

## Tech Stack & Documented Deviations

The original prototype specification listed Python 3.11+ (FastAPI, NetworkX, pytest) and Leaflet/Canvas:

1. **Backend runtime deviation (`Node.js + TypeScript + Express + ws + Vitest`)**:
   Python 3.11+ was not installed on the target Windows environment (only Node.js v26.15.0 and npm 11.21.3 were available). With user confirmation, the backend was built in **Node.js + TypeScript** using **Express** for REST APIs, **`ws`** for WebSocket live state updates, an explicit **Dijkstra** shortest-travel-time solver over an adjacency graph (`CityGraph`), and **Vitest** for unit tests.
2. **Map visualization (`Interactive SVG Synthetic City Graph`)**:
   Chosen instead of Leaflet with OpenStreetMap tiles so the entire prototype runs 100% offline with crisp rendering of road segments, traffic multipliers, blocked edges, solid recommended routes, dashed alternative routes, and response units.
3. **Storage**: In-memory state store (`StateManager`) with deterministic reset for repeatable scenarios and fast unit tests.

---

## What Is Simulated (and What Is Not Implemented)

### Simulated in This Prototype
- **City road network**: A synthetic 54-node (`N01`–`N54`) weighted graph across 5 synthetic districts (`Westgate Heights`, `North Industrial`, `Central Civic`, `Harbor Logistics`, `Southgate District`).
- **Travel times & traffic**: Every road edge uses simulated `baseTravelTimeSec * trafficMultiplier` weights. Routing uses Dijkstra weighted graph travel time, never straight-line Euclidean distance.
- **Road blockages**: Any edge can be marked blocked/restored dynamically, triggering automatic route recalculation and unit re-ranking.
- **Response units**: Five synthetic units (`U1`, `U2`, `U4` fire engines; `U3`, `U5` ambulances, with `U5` initially busy) supporting status transitions (`available`, `busy`, `out_of_service`).
- **Signal ingestion**: Accepts only simulated `caller_report` and `sensor_reading` inputs, deduplicating signals at the same location within a 120-second simulated window.
- **Elapsed time & confidence**: All timings (`T+XXs`), travel-time ETAs, and confidence scores (`0.00`–`1.00`) are **simulated**.

### Not Implemented / Out of Scope
- **No real speech-to-text, computer vision, or MQTT brokers**: Planned interface contracts exist only as synthetic data stubs in `backend/src/stubs/plannedInterfaces.ts` (exposed read-only via `GET /api/stubs/planned-interfaces`).
- **No real traffic feeds or external map tiles**: Traffic is simulated via per-edge multipliers.
- **No live emergency feeds or citizen PII**: No real 911/CAD connections, addresses, or phone numbers.
- **No multi-user auth / RBAC**: Uses a single demo dispatcher session (`Demo Dispatcher (Synthetic)`).
- **No offline-first edge sync or external database persistence**.

---

## Deterministic Scoring Rules (Not a Trained Model)

Confidence and severity in `backend/src/incidents/rules.ts` are computed by transparent, deterministic rules—**not** a machine learning model:

1. **Single-signal simulated confidence**:
   - `caller_report`: `low` certainty = `0.32`, `medium` = `0.42`, `high` = `0.48`.
   - `sensor_reading`: reading `< 0.30` = `0.28`, `< 0.60` = `0.40`, `>= 0.60` = `0.42`.
2. **Corroboration**:
   - Combining both `caller_report` and `sensor_reading` at the same location within `120s` adds their scores (capped at `0.95`; e.g., `0.48 + 0.42 = 0.90`).
   - Multiple signals from the same source type add `+0.12` (capped at `0.80`).
3. **False-alarm & low-confidence guard**:
   - Any signal with `falseAlarmFlag: true` or sensor reading `< 0.25` marks `falseAlarmFlagged = true`, caps confidence at `<= 0.35`, forces `severity = "low"`, and routes the incident immediately to `under_review` (Review Queue).
   - Any incident with `confidence < 0.60` or `falseAlarmFlagged === true` is held in the Review Queue (`under_review`) and is **never auto-dismissed** or auto-dispatched.
4. **Severity rules**:
   - `smoke`: `high` if corroborated or sensor reading `>= 0.75`; `medium` if caller certainty `>= medium` or reading `>= 0.40`; else `low`.
   - `hazard`: `high` if corroborated or reading `>= 0.70`; else `medium`.
   - `medical`: `high` if corroborated or high-certainty caller; else `medium`.
   - `alarm`: `high` if corroborated and reading `>= 0.80`; `medium` if corroborated; else `low`.

---

## Setup & Run Instructions

### 1. Install Dependencies
```powershell
npm.cmd --prefix backend install
npm.cmd --prefix frontend install
```
*(Note: On Windows PowerShell where execution policy restricts `.ps1` wrappers, use `npm.cmd`.)*

### 2. Run Backend & Frontend (Development)
Open two terminals in the project root:

**Terminal 1 — Backend API & WebSocket Server (`http://localhost:8000`)**:
```powershell
npm.cmd --prefix backend run dev
```

**Terminal 2 — Frontend Vite Dashboard (`http://localhost:5173`)**:
```powershell
npm.cmd --prefix frontend run dev
```
Then open `http://localhost:5173` in a browser. Vite proxies `/api` and `/ws` to `http://localhost:8000`.

### 3. Build for Production Verification
```powershell
npm.cmd --prefix backend run build
npm.cmd --prefix frontend run build
```

---

## Running Tests

### Backend Unit Tests (Vitest)
Covers: synthetic road graph (Module 1), unit status & deterministic scoring rules (Modules 2–3), two-source signal ingestion & deduplication (Module 4), unit filtering / shortest-time ranking / blocked-edge re-routing (Module 5), mandatory human approval gate & review queue retention (Module 6), scenario runner sequence (Module 7), and audit log JSON export (Module 8).
```powershell
npm.cmd --prefix backend test
```

### Frontend Component Tests (Vitest + React Testing Library)
Covers: `Conceptual prototype` and `Synthetic` dashboard labels, `Simulated time` display, Incident Panel approval/override/reject/review controls, disabled approval gate on review-queue items, and Review Queue retention UI.
```powershell
npm.cmd --prefix frontend test
```

---

## Scenario Walkthrough: "Warehouse Smoke Incident"

1. Click **Start** in the Scenario Runner bar at the top of the dashboard.
2. **T+0s (Simulated)**: Synthetic caller report received at `N24` (Warehouse 4B) -> `INC-001` created (`new`).
3. **T+4s (Simulated)**: Synthetic smoke sensor reading corroborates at `N24` -> deduplicated into `INC-001` (`corroborated`).
4. **T+9s (Simulated)**: Deterministic scoring classifies `INC-001` as `severity: high`, `confidence: 0.90 (simulated)`.
5. **T+14s (Simulated)**: Dispatch engine filters out unsuitable/busy units (`U3`, `U5`), computes Dijkstra travel times, and recommends **`U1`** (`135s simulated`) with **`U2`** (`175s simulated`) as alternative route (`awaiting_approval`).
6. **T+20s (Simulated)**: Edge `E_N15_N24` (Foundry Ave) is blocked -> route recalculates automatically: **`U2`** becomes Rank #1 (`175s simulated`, solid line) and **`U1`** reroutes to a detour (`220s simulated`, dashed alternative line).
7. **T+28s (Simulated)**: Scenario pauses at the **Human Approval Gate** — dispatch cannot complete automatically.
8. Click **Approve Dispatch** (or **Override** to pick a different unit) in the Incident Panel. The unit transitions to `busy`, `INC-001` transitions to `dispatched`, and the scenario completes.
9. To test the **Review Queue**, click **Simulate Signal** in the top bar and choose **Inject Low-Confidence Caller (Review Queue)** or **Inject False-Alarm Sensor (Review Queue)**.
10. Click **Export Audit JSON** to download the full JSON audit log (`GET /api/audit/export`).

---

## Known Limitations & Planned Next Steps

### Known Limitations
- **In-memory persistence**: State resets when the backend process restarts (no SQLite/external DB persistence enabled in this conceptual build).
- **Static node coordinates & instantaneous unit state**: Units do not animate along edges tick-by-tick after dispatch; dispatch records the assigned status and calculated route.
- **Single-dispatcher session**: No login screen, multi-operator locking, or role-based permissions.
- **Deterministic rule limits**: Rules do not learn or calibrate from historical data and assume binary road availability (`blocked` vs `open` with a scalar multiplier).

### Planned Next Steps
1. Add optional SQLite persistence (`node:sqlite` or SQLite adapter) for audit log durability across restarts.
2. Replace `backend/src/stubs/plannedInterfaces.ts` stubs with adapter implementations for controlled synthetic/replay MQTT, STT, and CV streams.
3. Add step-by-step simulated unit movement along dispatched path edges with mid-route re-routing support.
4. Expand test coverage with end-to-end WebSocket integration tests across multiple concurrent incidents.
