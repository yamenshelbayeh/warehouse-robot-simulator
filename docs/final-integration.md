# Yamen final integration — verification and Trello checklist

Verified locally on 2026-12-05, starting from `main` commit `5d9e90cb22b51c5c96da928ed47917663cf9ca44` (PRs #17, #18 and #12 already merged). Work is on `yamen/final-integration`; the agent does not merge `main`. Actual deployment is left to Yamen at his request.

## Executed verification

| Check | Observed result |
|---|---|
| .NET 10 dependency restore | Passed; stale package-index cache required `--no-http-cache` on the upgrade restore |
| Release solution build with `--warnaserror` | Passed, zero warnings/errors |
| Simulation tests | 48 passed, zero skipped |
| Backend/domain/PostgreSQL tests | 56 passed, zero skipped |
| Total backend tests | **104 passed**, with `WAREHOUSE_TEST_POSTGRES` set |
| Existing EF migrations | Applied to fresh disposable databases; upgrade from InitialWarehouse preserves existing robot data and initializes WaitTicks |
| Pending model changes | None; no duplicate migration added |
| Idempotent migration SQL generation | Passed |
| `--migrate` release command | Applied both migrations; rerun correctly reported database up to date |
| Published API artifact | `dotnet publish` passed; resulting DLL ran in Production locally for the final browser tests |
| Erfan's console demo | Passed; A* found the seven-step sample route |
| Final frontend lockfile install | `npm ci` passed |
| Frontend production build | Passed; existing large Three.js bundle produces an advisory size warning |
| Playwright against real API/PostgreSQL | **3 passed**; no API snapshot mocks in the delivery scenario |
| Local Docker image execution | Not run: Docker is not installed on this machine; image build is included in GitHub CI |
| Online API/PostgreSQL/Vercel deployment | **Not performed**; user-owned handoff |

Local environment: Windows, .NET SDK 10.0.404 / runtime 10.0.15, PostgreSQL 18.6, Node 24.22.1, npm 11.19.1, Playwright Chromium. The PostgreSQL instance was initialized separately on loopback port 55433. Tests generate their own `warehouse_tests_*` databases. Browser tests use a separate disposable database and the published API on port 5087, with the production frontend on port 4173. GitHub CI uses PostgreSQL 16 and Node 22, and includes the backend, migration, frontend, browser and Docker build checks; use the PR check results as evidence of its actual execution.

The first database attempt failed because the disposable server had not started; this was corrected before the successful runs. Browser testing also exposed a test expectation that incorrectly allowed reassigning a robot still carrying failed cargo; the test now verifies rejection. A cold API startup exceeded the initial UI assertion window, so browser checks explicitly wait for database readiness before starting UI timings. The final complete rerun passed.

## 1. Backend & API Improvements

- [x] Review existing API endpoints: preserve revision-guarded commands and Problem Details; document all routes.
- [x] Support multiple robots: three-robot scenario verified through HTTP, separate reloads and the browser.
- [x] Handle delivery tasks: create, priority assign-next, cancel, fail and completion verified.
- [x] Implement simulation status updates: snapshots expose tick, robot state, battery, task status, assignments, reservations and wait/deadlock diagnostics.
- [x] Ensure frontend compatibility: typed contracts include assignments/reservations; existing create requests remain valid. Optional initial robots/tasks allow atomic scenario creation.

Evidence: `ScenarioIntegrationTests`, existing `ApiIntegrationTests`, the frontend API client and real browser tests.

## 2. Database & EF Core Improvements

- [x] Review database models: retain aggregate relationships, coordinate keys, unique active assignments/reservations and revision concurrency token.
- [x] Manage robot data: positions, battery, cargo, wait counts and states persist across requests.
- [x] Manage warehouse layouts: full 12×16 layout and station/shelf data persist; invalid initial scenarios save nothing.
- [x] Manage delivery tasks: status/assignment history survives reload, cancellation and failure.
- [x] Verify database relationships and migrations: PostgreSQL constraint tests, concurrency tests, schema/model check, fresh migration and preserved-data upgrade test pass on EF Core/Npgsql 10.

Evidence: `MigrationUpgradeTests`, `WaitTrackingPersistenceTests`, `ApiIntegrationTests`, `ScenarioIntegrationTests`. No schema change was necessary beyond the already merged WaitTicks migration.

## 3. Simulation Algorithm Integration

- [x] Integrate A* pathfinding through the existing `SimulationAdapter`.
- [x] Support multiple robot coordination; independent deliveries complete in the live Main Warehouse.
- [x] Integrate collision avoidance; tests check unique positions, no edge swaps, walkability and matching reservations per tick.
- [x] Verify the already merged priority dispatch, wait tracking and constrained deadlock recovery.
- [x] Verify delivery pickup/dropoff transitions and battery/capacity eligibility through HTTP and PostgreSQL.

The screenshot exposes the first three checklist items; the last two bullets describe the requested verified scope, not a transcription of hidden Trello text. Erfan's algorithms were reused. The only domain bug changed here is clearing stale WaitTicks when a task fails while preserving carried cargo.

## 4. Frontend & Backend Integration

- [x] Provide actual robot positions in Main Warehouse, 3D Demo and 2D views.
- [x] Provide robot movement updates through serialized backend ticks; poll snapshots while paused.
- [x] Synchronize delivery task statuses and show each robot's assignment rather than relying on array order.
- [x] Verify frontend/backend communication using the production build across origins, configured CORS, error handling and stale revision recovery.
- [x] Test the complete simulation: all three live deliveries complete at tick 18 and survive a page reload/reselection.

Local demo remains clearly labelled and separate from live state. No fake live fallback or frontend-generated backend route is used.

## 5. Backend Deployment — handed to Yamen

- [ ] Configure the hosting environment: Dockerfile/settings prepared; user must provision and configure the service.
- [ ] Configure the production database: user must provision PostgreSQL and set credentials/TLS/backups.
- [ ] Deploy the backend API: user must build/deploy the selected commit and apply migrations.
- [x] Configure CORS in code and test allowed/disallowed origins. **The actual production origin still needs to be entered by the deployment owner.**
- [ ] Connect deployed frontend to live backend: set Vercel `VITE_API_BASE_URL`, configure matching API origin/host, and redeploy.
- [ ] Verify online functionality: perform the deployed end-to-end checklist.

Exact commands, settings, health checks and rollback guidance are in [deployment handoff](deployment.md). Do not mark the deployment card Done based on these local results.

## 6. Final Backend Testing & Documentation

- [x] Test API endpoints.
- [x] Test database operations.
- [x] Test simulation integration.
- [x] Fix remaining bugs found in this integration: local-only Main Warehouse, hidden live errors, array-based task association, stale waiting alert after failure, partial initial scenario creation, missing production API origin/CORS and outdated readiness detection.
- [x] Update GitHub documentation, API contract, setup, frontend guide, deployment handoff and CI.
- [x] Prepare the final demonstration procedure in [frontend README](../frontend/README.md).

The sixth Trello checklist item is cut off in the supplied screenshot; the final demonstration bullet records the explicit request, without claiming to know that hidden wording. Trello cards themselves were not modified.

## Remaining boundaries

The simulator uses conservative collision checks and safe recovery proposals, not a guarantee of progress in every layout. Charging, unattended dispatch, failed-cargo recovery and user authentication are not added. No hosted deployment was performed. The user's original Documents checkout and synced project reference files were left untouched.
