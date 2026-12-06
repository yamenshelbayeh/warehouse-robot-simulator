# Backend test coverage

The coverage run started from main commit `b7f5d86`. Running the original 104 tests reproduced the previously committed report exactly, including its denominators. The updated suite adds 34 test cases. The application and frontend code are unchanged.

[HTML report](index.html) · [Cobertura XML](Cobertura.xml) · [Text summary](Summary.txt) · [Handwritten-code summary](Summary.Handwritten.txt)

## Same-scope comparison

Debug builds on .NET SDK 10.0.404, Coverlet collector 6.0.2, and ReportGenerator 5.6.3 merge the Cobertura outputs from both backend test projects. All runs used the disposable PostgreSQL 18.6 instance via `WAREHOUSE_TEST_POSTGRES`. The unfiltered view retains generated sources and migrations, as the original report did. Percentages use ReportGenerator's display precision.

| Metric | Baseline | Updated | Target |
|---|---:|---:|---:|
| Overall lines | 85.0% (2,716/3,193) | 91.7% (2,931/3,193) | 95% |
| Overall branches | 58.2% (363/623) | 73.9% (461/623) | 80% |
| Overall methods | 87.6% (206/235) | 93.1% (219/235) | 95% |
| Simulation lines | 90.5% | 99.4% | — |
| Warehouse API lines | 84.3% | 90.7% | — |

The unfiltered result falls short of all three targets. Generated source files account for 246 of the 262 uncovered lines, 145 of the 162 uncovered branches and 15 of the 16 uncovered methods. The development OpenAPI test exercises the generated document through its public route. The remaining generator internals include paths for metadata the application does not supply. The HTML has class-level counts for those files. In-memory generated OpenAPI source text is unavailable in the default build, so HTML cannot render its source lines.

## Handwritten-code comparison

Apply the same ReportGenerator file filters to both sets of raw inputs. This secondary view excludes `OpenApiXmlCommentSupport.generated.cs`, EF migration `*.Designer.cs`, and `WarehouseDbContextModelSnapshot.cs`. It retains migration `Up` and `Down` implementations and the application entry point.

| Metric | Baseline | Updated |
|---|---:|---:|
| Lines | 94.8% (1,803/1,900) | 99.1% (1,884/1,900) |
| Branches | 87.0% (363/417) | 95.9% (400/417) |
| Methods | 97.5% (202/207) | 99.5% (206/207) |
| Simulation lines | 90.5% | 99.4% |
| Warehouse API lines | 95.9% | 99.0% |

All three targets are met in this separate view. Remaining handwritten gaps include defensive A* queue checks, the optional default recovery method, the standalone migration entry point, and some database conflict and recovery branches. The standalone `--migrate` command was exercised against the browser test database outside the coverage collector.

## Added cases

- **Simulation — 17 cases.** Wait counts saturate and reset correctly. Invalid IDs and thresholds are rejected. The detector separates disjoint cycles from tails, self-links, and missing blockers. The recovery planner skips unsafe pockets and tries a lower-ID candidate when earlier choices cannot move. Collision checks distinguish following a moving robot from swapping cells. Assignment skips a geometrically close robot when it has no path. RobotWaitTracker, DeadlockDetector, and DeadlockRecoveryPlanner each reach 100% line coverage.
- **Warehouse API — 17 cases.** HTTP tests cover robot enable and disable persistence, dispatch eligibility, layout edit restrictions, revision conflicts between two different commands, warehouse sorting and creation location, and malformed or invalid requests with no partial writes. Additional cases cover development OpenAPI, liveness when PostgreSQL is unavailable, real migration rollback and reapplication, unreachable dropoffs, and rejection of unsafe recovery proposals while preserving positions, battery, and reservations.

Verification passed with 65 simulation tests and 73 API/domain tests, including the PostgreSQL tests, with zero failures or skips. All three existing Playwright tests passed against an API backed by a separately migrated disposable PostgreSQL database. The frontend also passed `npm ci` and its production build. Browser tests are a separate regression check and do not contribute to backend coverage.

## Reproduce

From the repository root with .NET 10 and PowerShell 7, set `WAREHOUSE_TEST_POSTGRES` to a disposable server as described in the [backend setup guide](../backend-setup.md), then run:

```powershell
pwsh -File backend/measure-coverage.ps1
```

The script pins the ReportGenerator version through the tool manifest and verifies both test runs passed without skips before replacing the reports. Raw Coverlet and TRX results are kept in an ignored `backend/TestResults/coverage-*` directory. The regenerated XML uses repository-relative source paths without changing coverage counts. See the [frontend guide](../../frontend/README.md#verification) for the separate Playwright run.
