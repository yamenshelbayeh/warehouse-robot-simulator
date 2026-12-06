# Warehouse Robot Simulator

A multi-robot warehouse simulation system for coordinating autonomous robots that move through a warehouse, receive tasks, calculate routes, avoid collisions, and complete orders efficiently.

## Project Goal

The project focuses on non-trivial simulation and decision-making logic rather than simple CRUD functionality. The core challenges include pathfinding, task assignment, collision avoidance, route reservation, battery-aware decisions, and performance analysis.

## Planned Features

- Configurable warehouse grid with shelves, stations, obstacles, and charging points
- Multiple autonomous robots with position, state, battery level, and assigned tasks
- A* pathfinding through the warehouse
- Dynamic task assignment based on distance, workload, priority, and battery level
- Collision prevention and route reservation between robots
- Dynamic rerouting when paths become blocked
- Battery usage and charging behavior
- Order queue with priorities
- Simulation controls: start, pause, reset, and speed adjustment
- Live warehouse visualization
- Statistics such as order completion time, robot utilization, travel distance, and waiting time

## Technology Stack

### Frontend
- React
- TypeScript
- HTML / CSS

### Backend
- C#
- ASP.NET Core
- Entity Framework Core

### Database
- PostgreSQL

### Testing
- xUnit for backend tests
- Playwright browser tests against the real API and PostgreSQL

## Repository Structure

```text
warehouse-robot-simulator/
├── backend/      # ASP.NET Core backend and simulation engine
├── frontend/     # React + TypeScript user interface
├── docs/         # Architecture, diagrams, and project documentation
├── docker-compose.yml
└── README.md
```

## Core Simulation Flow

```text
Order created
    ↓
Find eligible robots
    ↓
Estimate task cost for each robot
    ↓
Assign the best robot
    ↓
Calculate route with A*
    ↓
Reserve path / avoid collisions
    ↓
Move robot through simulation ticks
    ↓
Pick up and deliver order
    ↓
Update statistics and robot state
```

## Status

The .NET 10 backend includes EF Core/Npgsql persistence, guarded task transitions,
battery/capacity eligibility, priority dispatch, wait/deadlock diagnostics and atomic
movement ticks with cell reservations. The Main Warehouse 12×16 visualization now
uses real backend snapshots in Live mode, including three robots and task controls.
The local demos provide automatic playback in 2D, 3D, and Main Warehouse. Live mode
supports read-only snapshot refresh, automatic or manual delivery assignment, and
restart into a new persisted run that preserves the previous run.

- [Run the backend and its demo](docs/backend-setup.md)
- [Run the frontend and live Main Warehouse](frontend/README.md)
- [Deployment handoff: API, PostgreSQL and existing Vercel frontend](docs/deployment.md)
- [Final integration verification and per-card checklist](docs/final-integration.md)
- [Current test coverage and report generation](docs/test-coverage/README.md)
- [Domain model and ER diagram](docs/backend-domain.md)
- [Public API and simulation integration contracts](docs/backend-contracts.md)

The API reuses Erfan's existing `Simulation` library for A*, robot selection,
collision checks, prioritization and safe deadlock recovery proposals. The current
tick policy is conservative and does not guarantee progress for every grid.
Automatic charging, unattended task dispatch and recovery of failed cargo remain
outside this integration. Actual hosting/deployment is user-owned and is not
claimed complete.
