# Warehouse frontend — Runtime Terror

React, TypeScript and Three.js. The 2D View, 3D Demo and Main Warehouse all support live backend snapshots. **Local demo** remains available without an API and is explicitly labelled; its movements never write to PostgreSQL.

## Local setup

Start the API on port 5080 using [backend setup](../docs/backend-setup.md), then:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` and `/health` to the local API. Leave `VITE_API_BASE_URL` empty for this setup.

## Workspaces

Choose **Local demo** or **Live backend**, then select **Overview** for current fleet and progress, or **Simulation** for the map, robot inspector and playback. In live mode, **Deliveries** contains task management and the warehouse selector stays available in every workspace. Switching workspaces keeps playback running and preserves the selected robot, warehouse and 3D camera. Switching data sources or warehouse views still pauses playback.

## Local playback

The 2D View and 3D Demo share the original A* route. Main Warehouse runs the three-robot demo. **Start** plays from the current step, **Pause** holds that step, **Step** advances once, and **Reset** returns the selected demo to its starting state. Playback stops at completion. Changing the view or data source pauses playback. Local controls do not need PostgreSQL.

## Complete live demonstration

1. Open **Simulation**, select **Main Warehouse**, then **Live backend**.
2. Click **Create live Main Warehouse**. The API atomically creates the 12×16 layout, 48 shelf cells, three robots and three assigned deliveries. Failed validation saves nothing.
3. Use **Step** for one backend tick, or **Start/Pause** for serial ticks every 850 ms. Select R1/R2/R3 to inspect its actual position, state, battery, task and wait/deadlock indicators.
4. The default scenario completes all three deliveries at tick 18. The task table and completion percentage come from persisted task states. No frontend route is invented in live mode.
5. **Refresh snapshot** pauses playback and reloads the selected warehouse from PostgreSQL. It shows progress, the result, and the time of the last successful refresh. Refresh never writes a tick or resets data. After reloading the page, choose **Live backend**, refresh the list, and select the saved warehouse.
6. Open **Deliveries** to add tasks with existing pickup and dropoff stations, a load, and a priority. The most recently added row appears first and is marked **New**. **Assign next task** uses the backend priority dispatcher. To choose a robot yourself, open **Choose robot** on a pending delivery and select an available robot. Return to **Simulation** to start playback after assignment. A robot that completes a delivery becomes eligible again if it meets the next task's route, capacity, and battery requirements.
7. Cancel a pending or assigned delivery before pickup. Marking a delivery failed preserves any carried cargo, and a robot still carrying it cannot accept another task.
8. **Restart Simulation** asks for confirmation, then creates a new run at tick 0 with its original layout, robot positions, battery, and delivery setup. The original run remains available in the warehouse list. Older runs that advanced before starting setups were recorded cannot restart. Create a fresh live demo for those runs.

All three views share the same live snapshot. Main Warehouse renders any selected warehouse's actual dimensions/layout; creating a Main Warehouse uses Alhouri's 12×16 layout. The existing **Create live delivery demo** in the other views creates the original 1×5 scenario.

While paused, snapshots poll every 2.5 seconds without blocking controls. A response for an older revision or a different warehouse is ignored. User commands are serialized, and a stale revision pauses playback and reloads state without replaying the rejected command.

## Hosted frontend

Set public build variable `VITE_API_BASE_URL=https://your-api.example.com` in Vercel, without an `/api` suffix. Rebuild/redeploy after changing it. The API needs your exact frontend origin in `Cors__AllowedOrigins__0`. Never put passwords or API secrets in `VITE_` variables. See [deployment handoff](../docs/deployment.md).

## Verification

```powershell
npm ci
npm run build
```

For browser tests, use a disposable database and running API on port 5080. Configure its CORS origin as `http://127.0.0.1:4173`, then:

```powershell
$env:VITE_API_BASE_URL = 'http://127.0.0.1:5080'
$env:WAREHOUSE_E2E_API_URL = 'http://127.0.0.1:5080'
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright serves the production build on port 4173. The local tests cover automatic motion, completion, pause, resume, stepping, and timer cleanup across the three views. The live tests use the real API and PostgreSQL for restart, manual and automatic assignment, refresh feedback, stale replies, failure handling, and persisted deliveries after reload. Use a disposable database because the browser tests create warehouses. Screenshots and traces are saved in the ignored `test-results/` directory.

The dashboard uses the Warehouse/OS burgundy and ivory palette and a drafting-style 2D floor plan. In 3D, the procedural AMRs use the same robot IDs and positions as the existing simulation. Storage racks use instanced meshes, and screen-space ID plates stay legible while the camera moves. Pickup and dropoff markers use distinct colors and arrow shapes.

3D robot moves finish in 200 ms when frames are available. After a delayed frame, the model uses elapsed time to catch up to the current cell. Reduced-motion mode applies the new pose directly. The 3D motion regression tests check rendered positions on desktop and mobile, including frame gaps, stepping, playback, pause, completion and reset.

The browser suite checks the three callouts for visibility, overlap and color separation with local and live data, and exercises movement, camera reset, orbit, pan, zoom and a narrow viewport. The workspace tests cover keyboard navigation, the live-only Deliveries tab, local and live playback across tabs, and camera and robot selection preservation. They save all five available mode/workspace combinations at desktop and mobile widths in the `workspace-navigation` test output. The Three.js bundle still produces Vite's advisory size warning.
