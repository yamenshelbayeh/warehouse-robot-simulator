
## Platform Showcase

<div align="center">

<img src="docs/screenshots/simulation.png" width="100%" alt="Warehouse/OS interactive 3D warehouse simulation"/>

**Interactive 3D Warehouse — Real-time multi-robot coordination**

<br/>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/overview.png" width="100%" alt="Fleet overview"/>
      <br/>
      <b>Fleet Intelligence</b>
      <br/>
      System status, robot monitoring and simulation analytics.
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/deliveries.png" width="100%" alt="Delivery management"/>
      <br/>
      <b>Delivery Operations</b>
      <br/>
      Priority scheduling, task assignment and persistent delivery management.
    </td>
  </tr>
</table>

</div>

---

<div align="center">

# WAREHOUSE / OS

### Intelligent Warehouse Robot Simulator

**Autonomous navigation · Fleet coordination · Intelligent delivery management**

A multi-robot simulation platform combining intelligent pathfinding, real-time visualization and persistent warehouse operations.

![Status](https://img.shields.io/badge/STATUS-DEPLOYED-16856B?style=for-the-badge)
![Version](https://img.shields.io/badge/RELEASE-PHASE%202-8B1538?style=for-the-badge)
![Platform](https://img.shields.io/badge/PLATFORM-WEB-343238?style=for-the-badge)

[**Launch Application**](https://warehouse-robot-simulator.vercel.app/) · [Documentation](docs/) · [Test Coverage](docs/test-coverage/README.md)

---

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-242127?style=flat-square&logo=threedotjs)
![.NET](https://img.shields.io/badge/.NET-10-512BD4?style=flat-square&logo=dotnet)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

**SDE MANIACS — RUNTIME TERROR**

University of Debrecen · Software Development for Engineers · 2026

</div>

---

## 01 / Overview

Warehouse/OS is an interactive warehouse simulation platform designed to coordinate autonomous mobile robots in a shared industrial environment.

The system combines algorithmic decision-making, multi-robot coordination, persistent backend operations and interactive 2D and 3D visualization within a unified fleet-control dashboard.

Rather than focusing on conventional CRUD functionality, the project addresses practical computational challenges involving robot navigation, resource allocation, task scheduling, collision prevention and safe movement.

| Warehouse dimensions | Default fleet | Backend tests | Browser tests |
| :---: | :---: | :---: | :---: |
| **12 × 16** | **3 robots** | **142 passed** | **18 passed** |

## 02 / Platform Capabilities

| Capability | Description |
|---|---|
| Intelligent pathfinding | A* route calculation through warehouse obstacles and storage areas. |
| Fleet coordination | Multiple autonomous robots operating within a shared environment. |
| Collision prevention | Movement reservations and safe coordination between robots. |
| Deadlock management | Waiting diagnostics, cycle detection and safe recovery proposals. |
| Priority dispatch | Delivery scheduling based on priority, route feasibility and robot eligibility. |
| Manual assignment | Select an eligible robot for an individual delivery. |
| Battery management | Battery consumption tracking and battery-aware task eligibility. |
| Interactive visualization | Responsive 2D floor plans and industrial-style 3D warehouse models. |
| Persistent operations | Warehouse layouts, robot states, deliveries and assignments stored in PostgreSQL. |
| Simulation controls | Start, pause, resume, step, reset and restart. |
| Snapshot synchronization | Live backend state synchronization with refresh feedback. |
| Scenario restart | Create a fresh persisted simulation while preserving previous runs. |

## 03 / Application Workspaces

Warehouse/OS provides two operating modes through a unified, responsive interface.

### Local Demo

Explore the simulation without requiring a backend connection or database.

- **Overview** — Fleet statistics, robot summaries and simulation progress.
- **Simulation** — Interactive warehouse visualization, robot inspection and playback controls.

### Live Backend

Operate a persistent warehouse connected to the deployed ASP.NET Core API and PostgreSQL database.

- **Overview** — Live system statistics and fleet status.
- **Simulation** — Real backend-driven robot movement and warehouse operations.
- **Deliveries** — Task creation, prioritization, manual assignment and automatic dispatch.

Both modes support 2D View, 3D Demo and Main Warehouse visualization.

Workspace navigation preserves simulation state, selected robots and 3D camera settings.

## 04 / System Architecture

```mermaid
flowchart TD
    UI["Warehouse/OS<br/>React · TypeScript · Three.js"]
    LOCAL["Local Demo Engine"]
    API["ASP.NET Core REST API"]
    DOMAIN["Warehouse Domain & Application Services"]
    SIM["C# Simulation Engine"]
    EF["Entity Framework Core"]
    DB[("PostgreSQL")]

    UI --> LOCAL
    UI <-->|HTTPS / JSON| API
    API --> DOMAIN
    DOMAIN --> SIM
    DOMAIN <--> EF
    EF <--> DB

    style UI fill:#8B1538,color:#ffffff,stroke:#65112B
    style LOCAL fill:#F7F5F1,color:#242127,stroke:#CFC5C0
    style API fill:#F7F5F1,color:#242127,stroke:#8B1538
    style DOMAIN fill:#F7F5F1,color:#242127,stroke:#8B1538
    style SIM fill:#8B1538,color:#ffffff,stroke:#65112B
    style EF fill:#F7F5F1,color:#242127,stroke:#CFC5C0
    style DB fill:#16856B,color:#ffffff,stroke:#126B57
```

The architecture separates presentation, application services, simulation algorithms and persistence. The frontend consumes backend snapshots in Live mode, while the independent local demonstration remains available without database access.

## 05 / Simulation & Decision-Making

The simulation engine evaluates robot availability, task requirements and warehouse conditions before executing movement.

```mermaid
flowchart TD
    A["Delivery task created"] --> B["Evaluate eligible robots"]
    B --> C["Evaluate priority and route feasibility"]
    C --> D["Assign robot"]
    D --> E["Calculate route using A*"]
    E --> F["Validate movement and reservations"]
    F --> G["Execute simulation tick"]
    G --> H["Pickup and delivery"]
    H --> I["Persist updated warehouse state"]

    style A fill:#8B1538,color:#ffffff,stroke:#65112B
    style I fill:#16856B,color:#ffffff,stroke:#126B57
```

### Core algorithms

| Algorithm | Responsibility |
|---|---|
| A* Pathfinding | Calculates feasible routes through the warehouse grid. |
| Task Assignment | Selects robots according to eligibility and route cost. |
| Priority Scheduling | Determines the order in which pending deliveries are considered. |
| Collision Avoidance | Prevents conflicting robot movements and cell reservations. |
| Deadlock Detection | Identifies circular waiting dependencies between robots. |
| Deadlock Recovery | Proposes safe alternative movement where possible. |

## 06 / Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 6 |
| Visualization | Three.js, React Three Fiber, Drei |
| Interface | HTML, CSS, Inter |
| Backend | C#, .NET 10, ASP.NET Core |
| Persistence | Entity Framework Core, Npgsql |
| Database | PostgreSQL |
| Backend testing | xUnit |
| End-to-end testing | Playwright |
| Coverage analysis | Coverlet, ReportGenerator |
| Containerization | Docker |
| Continuous integration | GitHub Actions |
| Project management | Trello |

## 07 / Quality Assurance

The project uses automated backend tests and browser-based integration tests against a real API and disposable PostgreSQL databases.

<div align="center">

![Backend Tests](https://img.shields.io/badge/BACKEND_TESTS-142%2F142-16856B?style=for-the-badge)
![Browser Tests](https://img.shields.io/badge/BROWSER_TESTS-18%2F18-16856B?style=for-the-badge)

![Line Coverage](https://img.shields.io/badge/LINE_COVERAGE-92.7%25-8B1538?style=for-the-badge)
![Handwritten Coverage](https://img.shields.io/badge/HANDWRITTEN_LINES-99.2%25-8B1538?style=for-the-badge)

</div>

### Coverage evolution

| Metric | Initial baseline | Final coverage | Improvement |
|---|---:|---:|---:|
| Line coverage | 85.0% | **92.7%** | +7.7 pp |
| Branch coverage | 58.2% | **75.1%** | +16.9 pp |
| Method coverage | 87.6% | **93.7%** | +6.1 pp |

### Handwritten backend code

| Line coverage | Branch coverage | Method coverage |
| :---: | :---: | :---: |
| **99.2%** | **96.0%** | **99.5%** |

The handwritten-code measurement excludes specified generated sources while retaining application logic and migration implementations. The overall measurement retains generated code.

Frontend browser tests are reported separately and do not contribute to backend code coverage.

### Verification scope

- Algorithm correctness and edge cases.
- Collision prevention and deadlock diagnostics.
- Database persistence and migration consistency.
- API validation and concurrent commands.
- Automatic and manual delivery assignment.
- Local and live simulation playback.
- Scenario restart and snapshot synchronization.
- Workspace navigation and camera preservation.
- 3D robot movement and responsive layouts.

[Coverage methodology](docs/test-coverage/README.md) · [HTML report](docs/test-coverage/index.html) · [Coverage summary](docs/test-coverage/Summary.txt) · [GitHub Actions](../../actions)

## 08 / Cloud Deployment

The application is deployed using a separated cloud architecture.

```mermaid
flowchart LR
    USER["Web Browser"] --> V["Vercel<br/>React Frontend"]
    V <-->|HTTPS| R["Railway<br/>ASP.NET Core API"]
    R <--> P[("PostgreSQL")]

    style V fill:#8B1538,color:#ffffff,stroke:#65112B
    style R fill:#242127,color:#ffffff,stroke:#242127
    style P fill:#16856B,color:#ffffff,stroke:#126B57
```

| Service | Provider | Access |
|---|---|---|
| Frontend | Vercel | [Launch application](https://warehouse-robot-simulator.vercel.app/) |
| Backend | Railway | [Health endpoint](https://warehouse-robot-simulator-production.up.railway.app/health) |
| Database | Railway PostgreSQL | Private backend connection |
| API readiness | Railway | [Readiness endpoint](https://warehouse-robot-simulator-production.up.railway.app/health/ready) |

The deployed application supports live warehouse creation, simulation execution, delivery management and persistent state synchronization.

## 09 / Getting Started

### Clone the repository

```bash
git clone https://github.com/yamenshelbayeh/warehouse-robot-simulator.git
cd warehouse-robot-simulator
```

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`.

Local demo mode can be used without starting the backend.

### Backend

Requirements:

- .NET 10 SDK
- PostgreSQL
- Configured database connection

From the repository root:

```bash
dotnet restore WarehouseRobotSimulator.sln
dotnet build WarehouseRobotSimulator.sln
dotnet run --project backend/Warehouse.Api -- --urls http://localhost:5080
```

Configure the connection string and apply database migrations using the backend setup guide before running Live mode.

[Complete backend setup](docs/backend-setup.md) · [Frontend setup](frontend/README.md)

### Run tests

```bash
dotnet test WarehouseRobotSimulator.sln
```

For the complete database-backed test suite, configure a disposable PostgreSQL instance as described in the testing documentation.

Browser tests:

```bash
cd frontend
npm ci
npm run build
npx playwright install chromium
npm run test:e2e
```

The complete browser suite requires a running test API and disposable database.

### Generate coverage reports

```powershell
pwsh -File backend/measure-coverage.ps1
```

Configure the required test database environment variable before executing the coverage script.

## 10 / Repository Structure

```text
warehouse-robot-simulator/
│
├── backend/
│   ├── Simulation/
│   ├── Simulation.Demo/
│   ├── Simulation.Tests/
│   ├── Warehouse.Api/
│   └── Warehouse.Api.Tests/
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── e2e/
│
├── docs/
│   └── test-coverage/
│
├── .github/
│   └── workflows/
│
├── Dockerfile
├── docker-compose.yml
├── WarehouseRobotSimulator.sln
└── README.md
```

## 11 / Documentation

| Document | Description |
|---|---|
| [Backend Setup](docs/backend-setup.md) | Backend configuration, PostgreSQL and execution. |
| [Frontend Guide](frontend/README.md) | Workspaces, simulation controls and live operations. |
| [Domain Model](docs/backend-domain.md) | Domain entities, relationships and ER diagram. |
| [API Contracts](docs/backend-contracts.md) | REST endpoints and integration contracts. |
| [Deployment Guide](docs/deployment.md) | Cloud infrastructure, migrations and deployment. |
| [Integration Verification](docs/final-integration.md) | Integration requirements and verification. |
| [Test Coverage](docs/test-coverage/README.md) | Coverage methodology, results and reproduction. |

## 12 / Development Team

<div align="center">

### SDE MANIACS — RUNTIME TERROR

</div>

| Team member | Primary responsibility |
|---|---|
| **[Yamen](https://github.com/yamenshelbayeh)** | Backend development, database architecture, system integration, testing and cloud deployment. |
| **[Erfan](https://github.com/armaghanerfan)** | Simulation engine, A* pathfinding, fleet coordination, collision avoidance and scheduling algorithms. |
| **[Mohammed Alhouri](https://github.com/Mohammed-Alhouri)** | Frontend development, user interface, warehouse visualization and interactive 3D environment. |

Development was organized through GitHub branches, pull requests, code integration, automated CI checks and Trello-based task management.

<div align="center">

[Contributors](../../graphs/contributors) · [Repository Network](../../network) · [Pull Requests](../../pulls?q=is%3Apr)

</div>

## 13 / Scope & Limitations

Warehouse/OS is an academic simulation platform rather than a production industrial robot controller.

The current implementation uses conservative movement and recovery policies. Deadlock recovery does not guarantee progress in every possible warehouse configuration.

Automatic charging, unattended task dispatch and failed-cargo recovery remain outside the implemented scope.

The deployed API is a shared demonstration environment without individual user authentication and should not be used to store sensitive production data.

## 14 / Project Status

| Milestone | Status |
|---|---|
| Simulation engine | Complete |
| Backend & REST API | Complete |
| PostgreSQL persistence | Complete |
| Interactive 2D and 3D visualization | Complete |
| Frontend & backend integration | Complete |
| Premium frontend redesign | Complete |
| Automated testing | Passed |
| Coverage documentation | Complete |
| Cloud deployment | Operational at final verification |

---

<div align="center">

## WAREHOUSE / OS

**Intelligent simulation. Coordinated movement. Connected operations.**

[Launch Warehouse/OS](https://warehouse-robot-simulator.vercel.app/)

Developed by **SDE Maniacs — Runtime Terror**

University of Debrecen · 2026

</div>
