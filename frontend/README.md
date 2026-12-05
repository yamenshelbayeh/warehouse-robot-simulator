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

## Complete live demonstration

1. Select **Main Warehouse**, then **Live backend**.
2. Click **Create live Main Warehouse**. The API atomically creates the 12×16 layout, 48 shelf cells, three robots and three assigned deliveries. Failed validation saves nothing.
3. Use **Step** for one backend tick, or **Start/Pause** for serial ticks every 850 ms. Select R1/R2/R3 to inspect its actual position, state, battery, task and wait/deadlock indicators.
4. The default scenario completes all three deliveries at tick 18. The task table and completion percentage come from persisted task states. No frontend route is invented in live mode.
5. **Refresh snapshot** reloads persisted data; it does not reset or delete a warehouse. Reloading the page returns to local demo; choose Live backend, refresh the list and select the saved warehouse to resume it.
6. Add tasks with existing pickup/dropoff stations, a load and a priority. **Assign next task** uses the backend priority dispatcher. Cancellation is available before pickup; marking a delivery failed preserves any carried cargo. A robot carrying failed cargo cannot accept new work.

All three views share the same live snapshot. Main Warehouse renders any selected warehouse's actual dimensions/layout; creating a Main Warehouse uses Alhouri's 12×16 layout. The existing **Create live delivery demo** in the other views creates the original 1×5 scenario.

While paused, snapshots refresh every 2.5 seconds. Commands and refreshes are serialized. A stale revision pauses playback and reloads state without replaying the rejected command. Connection failures remain visible; there is no fallback to simulated live data.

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

Playwright serves the production build on port 4173 and calls the real API across origins. Tests create warehouses; use only the disposable test environment. They verify full delivery playback, reload, all views, stale revision recovery, task controls, preserved cargo after failure, and visible connection errors. Screenshots/traces go to ignored `test-results/`.

The original burgundy/ivory styling and controls are retained. The Three.js production bundle currently triggers Vite's advisory size warning; builds still succeed.
