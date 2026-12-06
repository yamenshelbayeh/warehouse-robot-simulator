# Test coverage and verification

![Backend tests, 142 of 142 passed](https://img.shields.io/badge/Backend%20tests-142%2F142-8B1538?style=flat-square&labelColor=500B23)
![Playwright tests, 18 of 18 passed](https://img.shields.io/badge/Playwright%20tests-18%2F18-8B1538?style=flat-square&labelColor=500B23)

[**HTML coverage report**](index.html) · [**Cobertura XML**](Cobertura.xml) · [**Text summary**](Summary.txt) · [**Handwritten-code summary**](Summary.Handwritten.txt) · [**GitHub Actions verification**](https://github.com/yamenshelbayeh/warehouse-robot-simulator/actions/runs/47686087686)

## Backend code coverage

The published coverage run started from main commit `aa1d129`, which included PR #22's coverage improvements and PR #23's pickup marker fix. It added four PostgreSQL-backed cases for the restart and manual assignment workflows. PR #22 established the comparison baseline by reproducing the original 104-test report. The coverage run passed 65 simulation tests and 77 API/domain tests, including the PostgreSQL tests, with zero failures or skips.

### Same-scope comparison

Debug builds on .NET SDK 10.0.404, Coverlet collector 6.0.2, and ReportGenerator 5.6.3 merge the Cobertura outputs from both backend test projects. All runs used the disposable PostgreSQL 18.6 instance via `WAREHOUSE_TEST_POSTGRES`. The unfiltered view retains generated sources and migrations, as the original report did. Percentages use ReportGenerator's display precision.

| Metric | Original | PR #22 | Current |
|---|---:|---:|---:|
| Overall lines | 85.0% (2,716/3,193) | 91.7% (2,931/3,193) | 92.7% (3,341/3,603) |
| Overall branches | 58.2% (363/623) | 73.9% (461/623) | 75.1% (494/657) |
| Overall methods | 87.6% (206/235) | 93.1% (219/235) | 93.7% (239/255) |
| Simulation lines | 90.5% | 99.4% | 99.4% |
| Warehouse API lines | 84.3% | 90.7% | 91.9% |

Overall percentages improved from PR #22 and remain below the previous 95% line, 80% branch, and 95% method goals. Generated source accounts for 246 of the 262 uncovered lines, 145 of the 163 uncovered branches and 15 of the 16 uncovered methods. The development OpenAPI test exercises the generated document through its public route. The remaining generator paths include metadata the application does not supply. The HTML has class-level counts for those files. The default build generates the OpenAPI source in memory, so the HTML has no source text to display for it.

### Handwritten-code comparison

Apply the same ReportGenerator file filters to both sets of raw inputs. This secondary view excludes `OpenApiXmlCommentSupport.generated.cs`, EF migration `*.Designer.cs`, and `WarehouseDbContextModelSnapshot.cs`. It retains migration `Up` and `Down` implementations and the application entry point.

| Metric | Original | PR #22 | Current |
|---|---:|---:|---:|
| Lines | 94.8% (1,803/1,900) | 99.1% (1,884/1,900) | 99.2% (1,984/2,000) |
| Branches | 87.0% (363/417) | 95.9% (400/417) | 96.0% (433/451) |
| Methods | 97.5% (202/207) | 99.5% (206/207) | 99.5% (225/226) |
| Simulation lines | 90.5% | 99.4% | 99.4% |
| Warehouse API lines | 95.9% | 99.0% | 99.1% |

All three targets are met in this separate view. Remaining handwritten gaps include defensive A* queue checks, the optional default recovery method, the standalone migration entry point, and some database conflict and recovery branches. The standalone `--migrate` command was exercised against the browser test database outside the coverage collector.

### Backend regression cases

- **Restart.** Verify that a completed warehouse stays intact, a new run restores the saved setup, and manually assembled, pending, and older run states behave as documented. Exercise stale and missing revisions against PostgreSQL.
- **Assignment.** Verify the exact eligible robot IDs against the configured battery, capacity, and enabled states. Choose a robot manually and confirm that the assignment persists and a stale write is rejected.
- **Existing backend scenarios.** The 138 existing cases still cover A*, collision avoidance, prioritization, waiting and deadlock recovery, task transitions, concurrent edits, persistence, invalid requests, and migration upgrades and rollbacks.

## Frontend browser testing

All **18 Playwright tests** passed in [GitHub Actions run 47686087686](https://github.com/yamenshelbayeh/warehouse-robot-simulator/actions/runs/47686087686), which verified redesign commit `7c403ea` now included in `main`. Playwright exercises the production frontend build in Chromium against the real API and a disposable PostgreSQL database. The line, branch, and method figures above come solely from the backend coverage collector.

| Regression area | What Playwright verifies |
|---|---|
| Workspace navigation | Keyboard navigation and active panel selection, live-only Deliveries, and the fallback to Simulation when leaving Live Backend. Local playback advances once per interval across tab changes, and live playback continues while Deliveries is open. |
| Camera and simulation state | The three robot labels and their leader lines keep their exact projected positions after orbiting, zooming, panning, and returning from Overview or Deliveries. The selected robot, warehouse, positions, and paused tick are preserved. |
| 3D robot movement | The rendered 3D Demo robot reaches each cell despite missed frames. The tests verify stepping, pause, resume, completion, reset, and reduced motion at desktop and mobile widths. |
| Robot label visibility | R1, R2, and R3 labels remain visible, distinct, and non-overlapping in local and live Main Warehouse. The suite also exercises movement, camera reset, orbit, pan, zoom, and a narrow viewport. |
| Responsive layouts | The suite checks all five available mode/workspace combinations for page overflow at desktop and mobile widths and captures screenshots. It also checks the three live workspaces at tablet width. |

The suite also covers automatic local playback across all three views, live delivery completion and persisted reload, restart confirmation and history, automatic and manual assignment, stale revisions and polling, failed cargo, and API error feedback.

## Reproduce

### Backend coverage

From the repository root with .NET 10 and PowerShell 7, set `WAREHOUSE_TEST_POSTGRES` to a disposable server as described in the [backend setup guide](../backend-setup.md), then run:

```powershell
pwsh -File backend/measure-coverage.ps1
```

The script pins the ReportGenerator version through the tool manifest and verifies both test runs passed without skips before replacing the reports. Raw Coverlet and TRX results are kept in an ignored `backend/TestResults/coverage-*` directory. The regenerated XML uses repository-relative source paths without changing coverage counts.

### Playwright

Follow the [frontend verification guide](../../frontend/README.md#verification) to build the frontend for the disposable test API, install Chromium, and run the browser suite.
