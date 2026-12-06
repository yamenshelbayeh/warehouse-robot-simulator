# Backend API and Simulation Integration

## 1. Overview

Our Warehouse Robot Simulator uses ASP.NET Core for the backend and a separate C# simulation library.

The backend manages warehouses, robots, delivery tasks, and database operations. The simulation library handles pathfinding, robot selection, and collision detection.

## 2. Integration with Erfan's Simulation

We use Erfan's existing algorithms instead of implementing them again.

| Component | Purpose |
|---|---|
| `WarehouseGrid` | Represents the warehouse layout |
| `AStarPathfinder` | Finds routes around obstacles |
| `TaskAssigner` | Selects the nearest available robot |
| `CollisionAvoidance` | Detects movement conflicts |
| `RobotState` | Represents the current robot state |

The backend communicates with these algorithms through `SimulationAdapter.cs`.

Warehouse positions use row and column coordinates, starting from `(0,0)`.

## 3. API Endpoints

Our backend provides REST API endpoints that the frontend can use.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/warehouses` | Get all warehouses |
| POST | `/api/warehouses` | Create a warehouse |
| GET | `/api/warehouses/{id}` | Get warehouse details |
| PUT | `/api/warehouses/{id}/cells/{row}/{column}` | Update a cell |
| POST | `/api/warehouses/{id}/robots` | Add a robot |
| PUT | `/api/warehouses/{id}/robots/{robotId}/enabled` | Enable or disable a robot |
| POST | `/api/warehouses/{id}/tasks` | Create a delivery task |
| POST | `/api/warehouses/{id}/tasks/{taskId}/assign` | Assign a robot |
| GET | `/api/warehouses/{id}/tasks/{taskId}/eligible-robots` | Return the revision and eligible robot IDs for a pending delivery |
| POST | `/api/warehouses/{id}/tasks/assign-next` | Assign the highest-priority eligible pending task |
| POST | `/api/warehouses/{id}/tasks/{taskId}/cancel` | Cancel a task |
| POST | `/api/warehouses/{id}/tasks/{taskId}/fail` | Mark an unfinished task failed; preserve carried cargo |
| POST | `/api/warehouses/{id}/ticks` | Advance the simulation |
| POST | `/api/warehouses/{id}/restart` | Create a fresh persisted run from a saved starting setup |
| GET | `/health` | Process liveness |
| GET | `/health/ready` | Database connectivity and migration readiness |

The API uses JSON to send and receive data.

Requests that change an existing warehouse include `expectedRevision`, which helps prevent conflicting updates. If the warehouse has changed, the API returns an HTTP 409 error.

Every successful command returns a complete `WarehouseSnapshot`: identity, dimensions, tick, revision, cells, robots, tasks, assignments and current-tick reservations. Robots include `waitTicks`, `needsAttention` and `possibleDeadlock`. The frontend associates tasks with robots through `assignments`, not array order.

### Atomic initial scenarios

`POST /api/warehouses/` still accepts the original `{name, rows, columns, cells}` request. It now also accepts optional initial `robots`, `tasks` and `assignTasks`:

```json
{
  "name": "Atomic delivery",
  "rows": 1,
  "columns": 5,
  "cells": [
    {"position": {"row": 0, "column": 1}, "type": "Pickup"},
    {"position": {"row": 0, "column": 4}, "type": "Dropoff"}
  ],
  "robots": [{"position": {"row": 0, "column": 0}, "battery": 100, "capacity": 5}],
  "tasks": [{"pickup": {"row": 0, "column": 1}, "dropoff": {"row": 0, "column": 4}, "load": 2, "priority": 1}],
  "assignTasks": true
}
```

All objects are validated before the single atomic save. With `assignTasks: true`, every initial task must have an eligible robot or no part of the warehouse is saved. The initial snapshot has revision 0. Existing mutation requests continue to increment the revision once per successful command. The Main Warehouse frontend submits Alhouri's layout through this same endpoint; no parallel simulation API was introduced.

### Error behavior

Errors use Problem Details and a `code`: malformed/missing JSON fields return 400, missing warehouse/task/robot returns 404, and invalid transitions or unavailable resources return 409. `stale_revision` and `concurrent_change` mean refresh the snapshot and ask the user to retry; never silently replay a tick. `no_eligible_task` is a business conflict, not a connection failure.

### Manual assignment and restart

The eligibility endpoint returns `{revision, eligibleRobotIds}` for a pending task. It uses the same domain rules as `POST .../assign`, including enabled and idle state, no carried cargo, capacity, reachable pickup and dropoff, and the 10-point battery reserve. Submit `{expectedRevision, robotId}` to assign a specific robot. The server checks the revision and eligibility again before saving. `assign-next` remains available for priority dispatch.

Restart accepts `{expectedRevision}` and returns HTTP 201 with the new warehouse snapshot and its `Location`. Assigned demos save their initial setup at creation. Manually assembled warehouses save it immediately before their first tick. At tick 0 the current setup can be copied if there is at least one robot. A new run starts at tick and revision 0 with fresh task IDs, original pending or assigned deliveries, and no movement reservations or waiting state. The original run is unchanged. Snapshots expose `canRestart`. A previously advanced run without a saved setup returns `restart_unavailable`; the last recorded positions are insufficient to reconstruct its start.

## 4. Business Rules

The backend checks several conditions before assigning a robot:

- The robot must be available.
- The robot must have enough battery and carrying capacity.
- The pickup and delivery locations must be reachable.
- A robot cannot work on two tasks at the same time.
- Tasks can only be cancelled before pickup.
- Robot movements are checked to avoid collisions.

These rules help make robot assignment and movement more realistic.

## 5. Team Responsibilities

**Yamen — Backend and Database**

- Develop the ASP.NET Core API.
- Manage PostgreSQL using Entity Framework Core.
- Implement task rules and database operations.
- Save robot and task information.

**Erfan — Simulation Algorithms**

- Implement A* pathfinding.
- Develop robot selection algorithms.
- Improve collision avoidance and movement logic.

**Houri — Frontend**

- Build the user interface.
- Connect the frontend to the API.
- Display warehouses, robots, and task progress.

## 6. Testing

We use xUnit to test our backend and simulation.

The [coverage and regression report](test-coverage/README.md) records the current backend tests, browser checks, and measurement scope.

We also tested a complete delivery that finished in six simulation ticks.

## 7. Future Improvements

Some features are still planned:

- Automatic robot charging
- General deadlock resolution beyond the current safe-sidestep planner
- Unattended task scheduling (the priority dispatcher is already available through `assign-next`)
- Recovery/unloading after failed deliveries that still carry cargo
- Real-time simulation updates

The current implementation provides the foundation for adding these features later.
