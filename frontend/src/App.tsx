
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  ApiError,
  type Position,
  type WarehouseSnapshot,
} from './api';
import Warehouse3D from './components/warehouse/Warehouse3D';
import ManualAssignment from './components/ManualAssignment';
import WorkspaceTabs, { type Workspace } from './components/WorkspaceTabs';
import { getRobotColor } from './palette';
import { finalWarehouseLayout } from './data/warehouseLayout';
import {
  advanceFleet,
  createInitialFleet,
  fleetFinished,
} from './data/fleetSimulation';
import './style.css';

type Mode = 'demo' | 'live';
type ViewMode = '2d' | '3d' | 'main';

const DEFAULT_COLOR = getRobotColor('R1');

const demoRoute: Position[] = [
  { row: 0, column: 0 },
  { row: 1, column: 0 },
  { row: 2, column: 0 },
  { row: 2, column: 1 },
  { row: 2, column: 2 },
  { row: 2, column: 3 },
  { row: 2, column: 4 },
  { row: 3, column: 4 },
];

const demoShelves = new Set([
  '1,1',
  '1,2',
  '1,3',
  '3,2',
]);

const demoShelfPositions = Array.from(demoShelves, cell => {
  const [row, column] = cell.split(',').map(Number);
  return { row, column };
});

const key = (p: Position) =>
  `${p.row},${p.column}`;

const same = (a: Position, b: Position) =>
  a.row === b.row && a.column === b.column;

// ==========================================
// CONTROL ICONS
// ==========================================

function Icon({
  name,
}: {
  name: 'play' | 'pause' | 'step' | 'reset' | 'robot' | 'grid' | 'pulse' | 'timer';
}) {
  const paths = {
    robot: <><rect x="4" y="6" width="16" height="12" rx="4" /><path d="M8 6V4m8 2V4M8 18v2m8-2v2m-8-7h8m-6-4h4" /></>,
    grid: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M4 15h16M10 4v16m5-16v16" /></>,
    pulse: <path d="M3 12h4l3-6 4 12 3-6h4" />,
    timer: <><circle cx="12" cy="13" r="7" /><path d="M12 9v4l2 2M10 3h4m4 4 1-1" /></>,
    play: (
      <path d="m8 5 11 7-11 7z" fill="currentColor" />
    ),
    pause: (
      <path d="M8 5v14M16 5v14" strokeWidth="3" />
    ),
    step: (
      <>
        <path d="m5 5 9 7-9 7z" />
        <path d="M19 5v14" />
      </>
    ),
    reset: (
      <path d="M3 11a9 9 0 1 1 2.6 6.4M3 4v7h7" />
    ),
  };

  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

// ==========================================
// COLORED ROBOT ICON
// ==========================================

function RobotIcon({ large = false, color = DEFAULT_COLOR }: { large?: boolean; color?: string }) {
  return (
    <svg className={`robot-svg ${large ? 'large' : ''}`} viewBox="0 0 80 80"
      role="img" aria-label="Warehouse robot">
      <ellipse cx="40" cy="67" rx="29" ry="5" fill="#221C28" opacity=".18" />
      {[17, 56].map(x => <rect key={x} x={x} y="25" width="7" height="31" rx="3" fill="#27242D" />)}
      <rect x="20" y="14" width="40" height="48" rx="10" fill="#34313B" />
      <rect x="21" y="15" width="38" height="36" rx="9" fill="#E9E5E0" stroke="#FBF9F6" />
      <rect x="26" y="20" width="28" height="24" rx="5" fill={color} />
      <path d="M31 27h18m-18 4h18m-18 4h11" stroke="#fff" strokeWidth="1.5" opacity=".4" />
      <rect x="26" y="51" width="28" height="6" rx="2" fill="#19171E" />
      <path d="M30 54h20" stroke="#71DBC4" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
// ==========================================
// SHELF ICON
// ==========================================

function ShelfIcon() {
  return (
    <svg
      className="shelf-svg"
      viewBox="0 0 80 80"
      role="img"
      aria-label="Storage shelf"
    >
      <rect
        x="13"
        y="10"
        width="54"
        height="60"
        rx="4"
        fill="#627187"
      />

      {[15, 34, 53].map(y => (
        <g key={y}>
          <rect
            x="19"
            y={y}
            width="42"
            height="16"
            rx="2"
            fill="#caa77d"
            stroke="#ad8659"
            strokeWidth="1"
          />
          <path
            d={`M40 ${y}v16`}
            stroke="#ab865b"
            strokeWidth="1.5"
          />
        </g>
      ))}

      <path
        d="M14 32h52M14 51h52"
        stroke="#405169"
        strokeWidth="3"
      />

      <rect
        x="11"
        y="9"
        width="5"
        height="63"
        rx="2"
        fill="#455366"
      />

      <rect
        x="64"
        y="9"
        width="5"
        height="63"
        rx="2"
        fill="#455366"
      />
    </svg>
  );
}

// ==========================================
// GOAL ICON
// ==========================================

function GoalIcon() {
  return (
    <div className="goal-mark">
      <svg viewBox="0 0 40 42" aria-hidden="true">
        <path
          d="M11 37V6"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <path
          d="M13 7h22l-8 10 8 10H13z"
          fill="currentColor"
        />
      </svg>
      <span>GOAL</span>
    </div>
  );
}

// ==========================================
// ROBOT SELECTION PANEL
// ==========================================

const robotPhaseLabels: Record<string, string> = {
  ToPickup: 'To pickup',
  MovingToPickup: 'To pickup',
  PickingUp: 'Picking up',
  ToDropoff: 'To dropoff',
  MovingToDropoff: 'To dropoff',
  DroppingOff: 'Dropping off',
};
const robotPhaseLabel = (phase: string) => robotPhaseLabels[phase] ?? phase;

function MainFleetStatus({
  robots,
  selectedId,
  onSelect,
}: {
  robots: { id: string; phase: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="fleet-selector">
      <div className="section-divider-title">Select a robot</div>
      <div className="fleet-switch" role="group" aria-label="Select a robot">
        {robots.map(robot => {
          const color = getRobotColor(robot.id);
          const selected = robot.id === selectedId;

          return (
            <button
              key={robot.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(robot.id)}
              style={{ borderColor: selected ? color : undefined }}
            >
              <i style={{ backgroundColor: color }} aria-hidden="true" />
              {robot.id}
              {' · '}
              {robotPhaseLabel(robot.phase)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ==========================================
// MAIN APPLICATION
// ==========================================

export default function App() {
  const [mode, setMode] = useState<Mode>('demo');
  const [workspace, setWorkspace] = useState<Workspace>('overview');

  const [warehouseView, setWarehouseView] =
    useState<ViewMode>('2d');

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [fleet, setFleet] = useState(() =>
    createInitialFleet(finalWarehouseLayout)
  );

  const [selectedRobotId, setSelectedRobotId] =
    useState('R1');

  const [snapshot, setSnapshot] =
    useState<WarehouseSnapshot | null>(null);

  const [busy, setBusy] = useState(false);
  const commandInFlight = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<{ id: string; time: Date }>();
  const [manualTaskId, setManualTaskId] = useState('');
  const [newTaskId, setNewTaskId] = useState('');
  const [apiState, setApiState] =
    useState('Not connected');

  const [warehouses, setWarehouses] = useState<
    { id: string; name: string }[]
  >([]);

  const [selectedId, setSelectedId] = useState('');

  // ========================================
  // SIMULATION STATE
  // ========================================

  const main = warehouseView === 'main';
  const live = mode === 'live';

  const robot = snapshot?.robots.find(r => `R${r.id}` === selectedRobotId) ?? snapshot?.robots[0];
  const assignment = snapshot?.assignments.filter(a => a.robotId === robot?.id)
    .sort((a, b) => Number(b.active) - Number(a.active) || b.assignedAtTick - a.assignedAtTick)[0];
  const task = snapshot?.tasks.find(t => t.id === assignment?.taskId);
  const displayFleet = live ? {
    tick: snapshot?.tick ?? 0,
    robots: (snapshot?.robots ?? []).map(r => {
      const a = snapshot?.assignments.filter(x => x.robotId === r.id)
        .sort((x, y) => Number(y.active) - Number(x.active) || y.assignedAtTick - x.assignedAtTick)[0];
      const t = snapshot?.tasks.find(x => x.id === a?.taskId);
      return { id: `R${r.id}`, position: r.position, phase: r.state,
        battery: r.battery, pickup: t?.pickup ?? r.position, dropoff: t?.dropoff ?? r.position,
        route: [] as Position[], steps: 0 };
    }),
  } : fleet;

  const activeFleetRobot =
    displayFleet.robots.find(r => r.id === selectedRobotId) ??
    displayFleet.robots[0] ?? { id: '—', position: { row: 0, column: 0 },
      pickup: { row: 0, column: 0 }, dropoff: { row: 0, column: 0 },
      phase: 'No robot', battery: 0, steps: 0, route: [] };

  // Main Warehouse robot-specific colors
  const selectedRobotColor = main
    ? getRobotColor(activeFleetRobot.id)
    : DEFAULT_COLOR;

  const mainDone = !live && fleetFinished(fleet);

  const demoTotal = demoRoute.length - 1;
  const demoDone = step >= demoTotal;

  const liveDone =
    !!snapshot?.tasks.length && snapshot.tasks.every(t =>
      ['Completed', 'Cancelled', 'Failed'].includes(t.status));

  const finished = live ? liveDone : main ? mainDone : demoDone;
  const hasActiveDelivery = snapshot?.assignments.some(assignment => assignment.active) ?? false;
  const hasPendingDelivery = snapshot?.tasks.some(delivery => delivery.status === 'Pending') ?? false;
  const manualTask = snapshot?.tasks.find(delivery => delivery.id === manualTaskId && delivery.status === 'Pending');

  const position: Position = live
    ? (robot?.position ?? { row: 0, column: 0 })
    : demoRoute[step];

  const goal: Position = live
    ? (task?.dropoff ?? { row: 0, column: 4 })
    : demoRoute[demoTotal];

  const rows = live
    ? (snapshot?.rows ?? 1)
    : 4;

  const columns = live
    ? (snapshot?.columns ?? 5)
    : 5;

  const displayRows = main && !live
    ? finalWarehouseLayout.rows
    : rows;

  const displayColumns = main && !live
    ? finalWarehouseLayout.columns
    : columns;

  const shelfPositions: Position[] = live
    ? (
        snapshot?.cells
          .filter(c => c.type === 'Shelf')
          .map(c => c.position) ?? []
      )
    : demoShelfPositions;

  const cells = new Map(
    snapshot?.cells.map(c => [
      key(c.position),
      c.type,
    ]) ?? []
  );

  const routeCells = new Set(
    live ? [] : demoRoute.map(key)
  );

  const visitedCells = new Set(
    live
      ? []
      : demoRoute.slice(0, step + 1).map(key)
  );

  const currentTick = live
    ? (snapshot?.tick ?? 0)
    : step;

  const completedCount = live ? snapshot?.tasks.filter(t => t.status === 'Completed').length ?? 0 : fleet.robots.filter(
    r => r.phase === 'Completed'
  ).length;

  const taskCount = live ? snapshot?.tasks.length ?? 0 : fleet.robots.length;
  const percent = live || main
    ? Math.round(completedCount / Math.max(1, taskCount) * 100)
    : Math.round(step / demoTotal * 100);

  const ticks = live ? currentTick : main ? fleet.tick : step;
  let status = ticks ? 'Paused' : 'Ready';
  if (live && !snapshot) status = 'Not loaded';
  if (live && snapshot && !hasActiveDelivery && hasPendingDelivery) status = 'Waiting';
  if (playing) status = 'Running';
  if (live && snapshot?.robots.some(unit => unit.needsAttention)) status = 'Waiting';
  if (finished) status = live && completedCount < taskCount ? 'Finished' : 'Completed';
  if (live && (error || apiState === 'Unavailable')) status = 'Error';

  let tickBlocked = '';
  if (live && busy && !playing) tickBlocked = 'Wait for the current request to finish.';
  else if (live && !snapshot) tickBlocked = 'Load a live warehouse to start or step.';
  else if (finished) tickBlocked = live ? 'Assign a new delivery or restart the simulation.' : 'Reset the demo to play it again.';
  else if (live && !hasActiveDelivery) tickBlocked = 'Assign a pending delivery to a robot before starting.';
  const canTick = !tickBlocked;
  const assignmentBlocked = playing ? 'Pause playback to manage deliveries.'
    : busy ? 'Wait for the current request to finish.'
    : !hasPendingDelivery ? 'Create a delivery to assign a robot.' : '';

  // ========================================
  // BACKEND FUNCTIONS
  // ========================================

  // User commands share a synchronous guard. Polling never takes this lock.
  const runLive = useCallback(async (operation: () => Promise<void>, operationName?: string) => {
    if (commandInFlight.current) return;
    commandInFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
      setApiState('Connected');
    } catch (e) {
      setPlaying(false);
      if (e instanceof ApiError && ['stale_revision', 'concurrent_change'].includes(e.code) && snapshot) {
        try {
          setSnapshot(await api.warehouse(snapshot.id));
          setError('The warehouse changed in another session. Latest data loaded; review it before retrying.');
        } catch {
          setError('The warehouse changed in another session and refreshing failed. Check the connection and refresh before retrying.');
        }
      } else {
        setApiState(e instanceof ApiError && e.status < 500 ? 'Connected — command rejected' : 'Unavailable');
        const detail = e instanceof Error ? e.message : String(e);
        setError(operationName ? `${operationName}: ${detail}` : detail);
      }
    } finally {
      commandInFlight.current = false;
      setBusy(false);
    }
  }, [snapshot]);

  const refreshList = useCallback(() => runLive(async () => {
    await api.ready();
    setWarehouses(await api.warehouses());
    if (snapshot) setSnapshot(await api.warehouse(snapshot.id));
  }), [runLive, snapshot]);

  const loadWarehouse = useCallback((id: string) => {
    if (commandInFlight.current) return;
    setPlaying(false);
    setNotice('');
    setError('');
    setManualTaskId('');
    setNewTaskId('');
    if (!id) { setSelectedId(''); setSnapshot(null); return; }
    void runLive(async () => {
      const result = await api.warehouse(id);
      setSnapshot(result);
      setSelectedId(id);
      setSelectedRobotId('R' + (result.robots[0]?.id ?? 1));
    });
  }, [runLive]);

  const createLive = useCallback(() => {
    setPlaying(false);
    setNotice('');
    setManualTaskId('');
    setNewTaskId('');
    return runLive(async () => {
      await api.ready();
      const result = main ? await api.createMainWarehouse() : await api.createDeliveryDemo();
      setSnapshot(result);
      setSelectedId(result.id);
      setSelectedRobotId('R' + (result.robots[0]?.id ?? 1));
      setWarehouses(current => [...current, result]);
    });
  }, [main, runLive]);

  const updateLive = useCallback((command: (w: WarehouseSnapshot) => Promise<WarehouseSnapshot>,
    succeeded?: (before: WarehouseSnapshot, after: WarehouseSnapshot) => void) => {
    if (!snapshot || playing || commandInFlight.current) return;
    setNotice('');
    void runLive(async () => {
      const result = await command(snapshot);
      setSnapshot(result);
      succeeded?.(snapshot, result);
    });
  }, [runLive, snapshot, playing]);

  const advance = useCallback(async () => {
    if (live) {
      if (!snapshot || !canTick) return;
      await runLive(async () => { setSnapshot(await api.tick(snapshot)); });
    } else if (main) {
      setFleet(current => advanceFleet(current, finalWarehouseLayout));
    } else {
      setStep(s => Math.min(demoTotal, s + 1));
    }
  }, [main, live, snapshot, canTick, demoTotal, runLive]);

 // Refresh silently without disabling the interface.
const warehouseId = snapshot?.id;

useEffect(() => {
  if (!live || !warehouseId || playing || busy) return;

  let cancelled = false;
  let timer: number;

  const poll = async () => {
    try {
      if (!commandInFlight.current) {
        const latest = await api.warehouse(warehouseId);

        if (!cancelled && !commandInFlight.current) {
          setSnapshot(current =>
            current?.id === latest.id &&
            latest.revision > current.revision
              ? latest
              : current
          );

          setApiState(current =>
            current === 'Unavailable' ? 'Connected' : current
          );
        }
      }
    } catch {
      if (!cancelled && !commandInFlight.current) {
        setApiState('Unavailable');
      }
    } finally {
      if (!cancelled) {
        timer = window.setTimeout(poll, 2500);
      }
    }
  };

  timer = window.setTimeout(poll, 2500);

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}, [live, warehouseId, playing, busy]);
  // Schedule one next tick for the active view and data source. Changing either
  // source or view, pausing, or completing a run cancels the queued tick.
  useEffect(() => {
    if (!playing || !canTick || (live && busy)) return;
    const timer = window.setTimeout(() => void advance(), 850);
    return () => window.clearTimeout(timer);
  }, [playing, canTick, ticks, advance, live, busy]);

  useEffect(() => {
    if (finished || (live && !hasActiveDelivery)) {
      setPlaying(false);
    }
  }, [finished, live, hasActiveDelivery]);

  function changeView(view: ViewMode) {
    setPlaying(false);
    setWarehouseView(view);
  }

  function changeMode(next: Mode) {
    setPlaying(false);
    setError('');
    setNotice('');
    setManualTaskId('');
    setMode(next);
    if (next === 'demo') setWorkspace(current => current === 'deliveries' ? 'simulation' : current);
  }

  function resetSimulation() {
    setPlaying(false);
    if (main) setFleet(createInitialFleet(finalWarehouseLayout));
    else setStep(0);
  }

  async function refreshSnapshot() {
    if (!snapshot || commandInFlight.current) return;
    setPlaying(false);
    setNotice('');
    setRefreshing(true);
    try {
      await runLive(async () => {
        const latest = await api.warehouse(snapshot.id);
        setSnapshot(current => current?.id === latest.id && latest.revision >= current.revision ? latest : current);
        setLastRefresh({ id: latest.id, time: new Date() });
        setNotice('Snapshot refreshed.');
      }, 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  }

  function restartSimulation() {
    if (!snapshot?.canRestart || commandInFlight.current) return;
    setPlaying(false);
    if (!window.confirm('Restart from the original setup? This creates a new run and keeps the current warehouse in your history.')) return;
    setNotice('');
    void runLive(async () => {
      const copy = await api.restart(snapshot);
      setSnapshot(copy);
      setSelectedId(copy.id);
      setSelectedRobotId('R' + (copy.robots[0]?.id ?? 1));
      setWarehouses(current => [...current, copy]);
      setManualTaskId('');
      setNewTaskId('');
      setNotice('Simulation restarted in a new warehouse. The previous run is still in the warehouse list.');
    }, 'Restart failed');
  }

  // ========================================
  // ROBOT INSPECTOR DATA
  // ========================================

  const inspectorPosition = main
    ? activeFleetRobot.position
    : position;

  const inspectorGoal = main
    ? (live ? (robot?.state === 'MovingToPickup' || robot?.state === 'PickingUp' ? activeFleetRobot.pickup : activeFleetRobot.dropoff) : activeFleetRobot.phase === 'ToPickup' ? activeFleetRobot.pickup : activeFleetRobot.dropoff)
    : goal;

  const inspectorStatus = live ? robot?.state ?? 'No robot' : main
    ? activeFleetRobot.phase
    : status;

  const overviewRobots = live || main ? displayFleet.robots
    : [{ id: 'R1', phase: status, position, battery: null }];
  const deliveries = snapshot?.tasks ?? [];

  // ========================================
  // APPLICATION INTERFACE
  // ========================================

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-content">
          <button type="button" className="branding" onClick={() => setWorkspace('overview')} aria-label="Warehouse/OS overview">
            <span className="brand-icon"><Icon name="grid" /></span>
            <strong>Warehouse<span className="red">/OS</span></strong>
          </button>
          <span className="workspace-tag"><span className="online-dot" data-connection={live ? apiState : 'Local'} />
            {live ? apiState : 'Local session'}
          </span>
        </div>
      </header>

      <main className="container" id="overview">
        <section className="intro">
          <div className="intro-copy">
            <div className="eyebrow">Warehouse operations</div>
            <h1>Fleet control</h1>
            <p>Monitor robot movement, warehouse routes, and deliveries.</p>
          </div>
          <div className="session-controls">
            <div className="mode-switch" role="group" aria-label="Data source">
              <button type="button" className={mode === 'demo' ? 'active' : ''} disabled={busy}
                aria-label="Local demo" aria-describedby="local-mode-detail"
                aria-pressed={!live} onClick={() => changeMode('demo')}>
                <span className="mode-icon"><Icon name="grid" /></span>
                <span><strong>Local demo</strong><small id="local-mode-detail">Explore the simulation</small></span>
              </button>
              <button type="button" className={live ? 'active' : ''} disabled={busy}
                aria-label="Live backend" aria-describedby="live-mode-detail"
                aria-pressed={live} onClick={() => changeMode('live')}>
                <span className="mode-icon"><Icon name="pulse" /></span>
                <span><strong>Live backend</strong><small id="live-mode-detail">Connected operations</small></span>
                <span className="online-dot" data-connection={live ? apiState : 'Not connected'} aria-hidden="true" />
              </button>
            </div>
            <span className="mode-caption">
              {main && !live ? '● LOCAL MULTI-ROBOT DEMO' : live ? '● LIVE API MODE' : '● A* DEMO MODE'}
            </span>
          </div>
        </section>
        <WorkspaceTabs live={live} active={workspace} onChange={setWorkspace} />
        {/* LIVE BACKEND CONTROLS */}
        {live && (
          <div className="backend-tools">
            <span>
              <strong>API:</strong> {apiState}
            </span>

            <button
              type="button"
              onClick={() => void refreshList()}
              disabled={busy}
            >
              Check connection / refresh
            </button>

            <select
              aria-label="Select warehouse"
              value={selectedId}
              onChange={e =>
                void loadWarehouse(e.target.value)
              }
              disabled={busy}
            >
              <option value="">
                Select a warehouse...
              </option>

              {warehouses.map(w => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="create-button"
              onClick={() => void createLive()}
              disabled={busy}
            >
              {main ? 'Create live Main Warehouse' : 'Create live delivery demo'}
            </button>
          </div>
        )}

        {live && error && (
          <div
            className="error-banner"
            role="alert"
          >
            <strong>API error</strong>{' '}{error}
          </div>
        )}

        {/* DASHBOARD STATISTICS */}
        {live && <div className="command-feedback" role="status">
          {refreshing ? 'Refreshing snapshot…' : notice}
        </div>}
        <section
          className={`kpis ${workspace === 'simulation' ? 'kpis-compact' : ''}`}
          hidden={workspace === 'deliveries'}
          aria-label="Simulation metrics"
        >
          <div className="kpi">
            <span className="metric-icon"><Icon name="robot" /></span>
            <span className="kpi-label">
              ROBOTS
            </span>

            <strong>
              {main
                ? displayFleet.robots.length
                : live
                  ? snapshot?.robots.length ?? 0
                  : 1}
            </strong>

            <span className="kpi-detail">
              Units in current simulation
            </span>
          </div>

          <div className="kpi">
            <span className="metric-icon"><Icon name="grid" /></span>
            <span className="kpi-label">
              WAREHOUSE GRID
            </span>

            <strong>
              {displayRows} × {displayColumns}
            </strong>

            <span className="kpi-detail">
              Grid cells · row and column
            </span>
          </div>

          <div className="kpi">
            <span className="metric-icon"><Icon name="timer" /></span>
            <span className="kpi-label">
              {main
                ? 'FLEET TICK'
                : live
                  ? 'CURRENT TICK'
                  : 'PATH LENGTH'}
            </span>

            <strong>
              {main
                ? displayFleet.tick
                : live
                  ? currentTick
                  : demoTotal}
            </strong>

            <span className="kpi-detail">
              {main && !live
                ? 'Local simulation steps'
                : live
                  ? 'Backend simulation ticks'
                  : 'A* demonstration steps'}
            </span>
          </div>

          <div className="kpi">
            <span className="metric-icon"><Icon name="pulse" /></span>
            <span className="kpi-label">
              STATUS
            </span>

            <strong className="state-title" data-state={status.toLowerCase().replace(/ /g, '-')}>
              {status}
            </strong>

            <span className="kpi-detail">
              {main
                ? `${completedCount} of ${live ? snapshot?.tasks.length ?? 0 : fleet.robots.length} tasks complete`
                : live
                  ? task?.status ?? 'No task'
                  : `${percent}% complete`}
            </span>
          </div>
        </section>

        <section id="workspace-overview" role="tabpanel" aria-labelledby="tab-overview"
          hidden={workspace !== 'overview'} tabIndex={0} className="overview-workspace">
          <section className="panel overview-fleet" aria-label="Fleet summary">
            <div className="panel-head">
              <div><h2>Fleet summary</h2><p>{live ? snapshot?.name ?? 'No live warehouse selected' : main ? 'Main warehouse demo' : 'A* route demo'}</p></div>
              <span className="head-tag">{overviewRobots.length} {overviewRobots.length === 1 ? 'robot' : 'robots'}</span>
            </div>
            {overviewRobots.length ? <ul className="fleet-summary">
              {overviewRobots.map(unit => (
                <li key={unit.id}>
                  <span className="overview-unit"><RobotIcon color={getRobotColor(unit.id)} /></span>
                  <div><strong>Robot {unit.id}</strong><small>Row {unit.position.row}, Col {unit.position.column}</small></div>
                  <span className="status-chip">{robotPhaseLabel(unit.phase)}</span>
                  <span className="overview-battery">{unit.battery === null ? 'Battery not modeled' : <>{unit.battery}% battery</>}</span>
                </li>
              ))}
            </ul> : <p className="overview-empty">Select or create a warehouse to see its robots.</p>}
          </section>
          <section className="panel overview-progress">
            <div className="panel-head"><div><h2>Simulation progress</h2><p>{live || main ? `Tick ${live ? currentTick : fleet.tick}` : `Step ${step} of ${demoTotal}`}</p></div></div>
            <div className="progress-block">
              <div className="progress-label"><span>{live || main ? 'Deliveries complete' : 'Route complete'}</span><strong>{percent}%</strong></div>
              <progress max={100} value={percent} aria-label="Overview completion" />
            </div>
            {(main || (live && snapshot)) && <dl className="overview-counts">
              <div><dt>Completed</dt><dd>{completedCount} / {taskCount}</dd></div>
              {live && <><div><dt>Active</dt><dd>{snapshot?.assignments.filter(item => item.active).length ?? 0}</dd></div>
                <div><dt>Pending</dt><dd>{deliveries.filter(item => item.status === 'Pending').length}</dd></div></>}
            </dl>}
            {live && <p className="overview-connection">Backend: <strong>{apiState}</strong></p>}
            <button type="button" className="btn btn-primary overview-action" onClick={() => {
              setWorkspace('simulation');
              document.getElementById('tab-simulation')?.focus();
            }}>Open simulation <span aria-hidden="true">→</span></button>
          </section>
        </section>

        {/* Keep the canvas and inspector mounted so workspace changes preserve the camera. */}
        <div className="dashboard" id="workspace-simulation" role="tabpanel"
          aria-labelledby="tab-simulation" hidden={workspace !== 'simulation'} tabIndex={0}>
          <section className="panel warehouse-panel" id="warehouse-map">
            <div className="panel-head">
              <div>
                <h2>
                  Warehouse map
                </h2>

                <p>
                  {main ? 'Main warehouse' : 'Simulation floor'} · {live ? 'Live snapshot' : 'Local demo'}
                </p>
              </div>

              <span className="head-tag">
                {displayRows} rows × {displayColumns} cols
              </span>
            </div>

            {/* VIEW SELECTION */}
            <div
              className="warehouse-view-switch"
              role="group"
              aria-label="Warehouse display mode"
              style={{ flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className={
                  warehouseView === '2d'
                    ? 'active'
                    : ''
                }
                disabled={busy}
                onClick={() => changeView('2d')}
                aria-pressed={warehouseView === '2d'}
              >
                2D View
              </button>

              <button
                type="button"
                className={
                  warehouseView === '3d'
                    ? 'active'
                    : ''
                }
                disabled={busy}
                onClick={() => changeView('3d')}
                aria-pressed={warehouseView === '3d'}
              >
                3D Demo
              </button>

              <button
                type="button"
                className={
                  warehouseView === 'main'
                    ? 'active'
                    : ''
                }
                disabled={busy}
                onClick={() => changeView('main')}
                aria-pressed={warehouseView === 'main'}
              >
                Main Warehouse
              </button>
            </div>

            {/* MAIN WAREHOUSE */}
            {main ? (
              <div className="warehouse-3d-container">
                <Warehouse3D
                  key={live ? snapshot?.id ?? 'unloaded' : 'demo'}
                  rows={displayRows}
                  columns={displayColumns}
                  robotPosition={activeFleetRobot.position}
                  goal={inspectorGoal}
                  shelves={live ? shelfPositions : finalWarehouseLayout.shelves}
                  pickups={live ? snapshot?.cells.filter(c => c.type === 'Pickup').map(c => c.position) ?? [] : finalWarehouseLayout.pickups}
                  dropoffs={live ? snapshot?.cells.filter(c => c.type === 'Dropoff').map(c => c.position) ?? [] : finalWarehouseLayout.dropoffs}
                  robots={displayFleet.robots.map(r => ({
                    id: r.id,
                    position: r.position,
                    status: r.phase,
                  }))}
                  routePositions={activeFleetRobot.route}
                  preview={!live}
                  resetPose={!live && fleet.tick === 0}
                />

                <div className="map-footnote">
                  {live ? 'Live snapshot: positions, stations and task states come from the backend. Select a robot in the inspector.' : 'Local multi-robot demo. This view does not change backend data.'}
                </div>
              </div>
            ) : warehouseView === '3d' ? (
              /* ORIGINAL 3D DEMO */
              <div className="warehouse-3d-container">
                <Warehouse3D
                  key={live ? snapshot?.id ?? 'unloaded' : 'demo'}
                  rows={rows}
                  columns={columns}
                  resetPose={!live && step === 0}
                  robotPosition={position}
                  goal={goal}
                  shelves={shelfPositions}
                  robots={live ? displayFleet.robots.map(r => ({ id: r.id, position: r.position, status: r.phase })) : undefined}
                  pickups={live ? snapshot?.cells.filter(c => c.type === 'Pickup').map(c => c.position) : undefined}
                  dropoffs={live ? snapshot?.cells.filter(c => c.type === 'Dropoff').map(c => c.position) : undefined}
                  routePositions={
                    live ? [] : demoRoute
                  }
                />
              </div>
            ) : (
              /* ORIGINAL 2D VIEW */
              <>
                <div className="map-stage">
                <div className="map-toolbar">
                  <div className="toolbar-label">
                    <span className="live-indicator" />
                    Floor plan
                  </div>

                  <div className="map-grid-reference">
                    Origin 00 / 00
                  </div>
                </div>

                <div className="map-container">
                  <div
                    className="grid-with-labels"
                    style={{
                      gridTemplateColumns:
                        `25px repeat(${columns}, minmax(0, 1fr))`,
                      width:
                        `min(100%, ${columns * 76 + 28}px)`,
                      minWidth: columns > 10 ? columns * 36 + 25 : undefined,
                    }}
                  >
                    <div className="corner-axis" />

                    {/* COLUMN NUMBERS */}
                    {Array.from(
                      { length: columns },
                      (_, c) => (
                        <div
                          className="axis-label"
                          key={`h${c}`}
                        >
                          {String(c).padStart(2, '0')}
                        </div>
                      )
                    )}

                    {/* WAREHOUSE GRID */}
                    {Array.from(
                      { length: rows },
                      (_, r) => (
                        <div
                          key={`row-${r}`}
                          style={{ display: 'contents' }}
                        >
                          <div className="axis-label row-axis">
                            {String(r).padStart(2, '0')}
                          </div>

                          {Array.from(
                            { length: columns },
                            (_, c) => {
                              const p = {
                                row: r,
                                column: c,
                              };

                              const cellType = live
                                ? (
                                    cells.get(key(p)) ??
                                    'Empty'
                                  )
                                : (
                                    demoShelves.has(key(p))
                                      ? 'Shelf'
                                      : 'Empty'
                                  );

                              const shelf =
                                cellType === 'Shelf';

                              const pickup =
                                cellType === 'Pickup';

                              const isRobot = live
                                ? (
                                    snapshot?.robots.some(
                                      x => same(x.position, p)
                                    ) ?? false
                                  )
                                : same(p, position);

                              const isGoal = live
                                ? cellType === 'Dropoff'
                                : same(p, goal);

                              const onRoute =
                                routeCells.has(key(p));

                              const visited =
                                visitedCells.has(key(p));

                              return (
                                <div
                                  key={key(p)}
                                  title={`Row ${r}, Col ${c}`}
                                  className={`cell
                                    ${shelf ? 'cell-shelf' : ''}
                                    ${onRoute ? 'cell-route' : ''}
                                    ${visited ? 'cell-visited' : ''}
                                    ${isGoal ? 'cell-goal' : ''}
                                    ${isRobot ? 'cell-robot' : ''}
                                  `}
                                >
                                  {isRobot ? (
                                    <div
                                      className={`robot-unit ${
                                        playing
                                          ? 'robot-moving'
                                          : ''
                                      }`}
                                    >
                                      <RobotIcon color={getRobotColor(`R${snapshot?.robots.find(unit => live && same(unit.position, p))?.id ?? 1}`)} />

                                      <span className="robot-unit-tag">
                                        R{live
                                          ? (
                                              snapshot?.robots.find(
                                                x => same(
                                                  x.position,
                                                  p
                                                )
                                              )?.id ?? 1
                                            )
                                          : 1}
                                      </span>
                                    </div>
                                  ) : shelf ? (
                                    <ShelfIcon />
                                  ) : isGoal ? (
                                    <GoalIcon />
                                  ) : pickup ? (
                                    <span className="pickup-mark" title="Pickup station" aria-label="Pickup station">P</span>
                                  ) : onRoute ? (
                                    <span className="route-marker" />
                                  ) : null}
                                </div>
                              );
                            }
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
                </div>

                {/* MAP LEGEND */}
                <div className="legend">
                  <div>
                    <span className="legend-robot">
                      <RobotIcon />
                    </span>
                    Robot
                  </div>

                  <div>
                    <span className="legend-shelf">
                      <ShelfIcon />
                    </span>
                    Storage
                  </div>

                  <div>
                    <i className="legend-route" />
                    A* route
                  </div>

                  <div>
                    <i className="legend-pickup" />
                    Pickup
                  </div>
                  <div>
                    <i className="legend-finish" />
                    Dropoff
                  </div>
                </div>

                <div className="map-footnote">
                  {live
                    ? 'Coordinates come from the backend snapshot.'
                    : 'Original seven-step A* demonstration.'}
                </div>
              </>
            )}
          </section>

          {/* ROBOT INSPECTOR */}
          <aside className="panel operations-panel" id="fleet">
            <div className="panel-head">
              <div>
                <h2>
                  Robot inspector
                </h2>

                <p>
                  Robot state and playback controls
                </p>
              </div>

              <span className="head-tag">
                {main
                  ? 'FLEET'
                  : live
                    ? 'API'
                    : 'DEMO'}
              </span>
            </div>

            {/* COLORED ROBOT SELECTOR */}
            {(main || live) && (
              <MainFleetStatus
                robots={displayFleet.robots}
                selectedId={activeFleetRobot.id}
                onSelect={setSelectedRobotId}
              />
            )}

            {/* COLORED ROBOT CARD */}
            <div
              className="unit-card"
              style={{
                borderColor: main
                  ? `${selectedRobotColor}55`
                  : undefined,
              }}
            >
              <div
                className="unit-portrait"
                style={{
                  borderColor: main
                    ? selectedRobotColor
                    : undefined,
                  background: '#ffffff',
                }}
              >
                <RobotIcon
                  large
                  color={selectedRobotColor}
                />
              </div>

              <div className="unit-details">
                <div className="unit-topline">
                  AUTONOMOUS MOBILE ROBOT
                </div>

                <h3
                  style={{
                    color: main
                      ? selectedRobotColor
                      : undefined,
                  }}
                >
                  Robot {main
                    ? activeFleetRobot.id
                    : `R${live
                        ? robot?.id ?? '–'
                        : 1}`}
                </h3>

                <span
                  className="status-chip"
                  style={{
                    color: selectedRobotColor,
                    borderColor: main
                      ? selectedRobotColor
                      : undefined,
                  }}
                >
                  {robotPhaseLabel(inspectorStatus)}
                </span>
              </div>
            </div>

            {/* SIMULATION BUTTONS */}
            <div className="section-divider-title control-divider">
              SIMULATION CONTROLS
            </div>

            <div className="actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={playing ? false : !canTick}
                onClick={() =>
                  setPlaying(p => !p)
                }
              >
                <Icon
                  name={
                    playing
                      ? 'pause'
                      : 'play'
                  }
                />

                {playing ? 'Pause' : 'Start'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                disabled={!canTick || (live && playing)}
                onClick={() => {
                  setPlaying(false);
                  void advance();
                }}
              >
                <Icon name="step" />
                Step
              </button>

              <button
                type="button"
                className="btn btn-outline"
                disabled={live && (busy || !snapshot)}
                onClick={live ? () => void refreshSnapshot() : resetSimulation}
              >
                <Icon name="reset" />

                {live ? 'Refresh snapshot' : 'Reset'}
              </button>
              {live && (
                <button type="button" className="btn btn-outline"
                  disabled={busy || !snapshot?.canRestart} onClick={restartSimulation}
                  aria-describedby="restart-help">
                  Restart Simulation
                </button>
              )}
            </div>

            {(tickBlocked || (live && playing)) && (
              <p className="controls-help">{tickBlocked || 'Pause playback to advance one tick at a time.'}</p>
            )}
            {live && (
              <p className="controls-help" id="restart-help">
                {snapshot && !snapshot.canRestart
                  ? 'This run has no saved starting setup. Create a fresh live scenario to enable restart.'
                  : 'Restart creates a new run from the starting setup and keeps the previous run.'}
                {lastRefresh && lastRefresh.id === snapshot?.id && (
                  <> Last refreshed <time dateTime={lastRefresh.time.toISOString()}>{lastRefresh.time.toLocaleTimeString()}</time>.</>
                )}
              </p>
            )}

            {/* NAVIGATION INFORMATION */}
            <div className="section-divider-title">
              NAVIGATION DETAILS
            </div>

            <div className="detail-list">
              <div>
                <span>
                  Current position
                </span>

                <strong>
                  Row {inspectorPosition.row},
                  {' '}Col {inspectorPosition.column}
                </strong>
              </div>

              <div>
                <span>
                  {main ? 'Next target' : 'Destination'}
                </span>

                <strong>
                  Row {inspectorGoal.row},
                  {' '}Col {inspectorGoal.column}
                </strong>
              </div>

              <div>
                <span>
                  {main
                    ? 'Task stage'
                    : live
                      ? 'Task status'
                      : 'Movement stage'}
                </span>

                <strong>
                  {main && !live
                    ? robotPhaseLabel(inspectorStatus)
                    : live
                      ? task?.status ?? 'No task'
                      : `${step} / ${demoTotal} steps`}
                </strong>
              </div>

              <div>
                <span>
                  {main || live
                    ? 'Battery'
                    : 'Algorithm'}
                </span>

                <strong>
                  {main
                    ? `${activeFleetRobot.battery}%`
                    : live
                      ? robot
                        ? `${robot.battery}%`
                        : '–'
                      : 'A* Pathfinding'}
                </strong>
              </div>

              {main && !live && (
                <div>
                  <span>
                    Robot movements
                  </span>

                  <strong>
                    {activeFleetRobot.steps} steps
                  </strong>
                </div>
              )}
            </div>

            {live && robot && (
              <div className="detail-list" aria-label="Robot diagnostics">
                <div><span>Waiting ticks</span><strong>{robot.waitTicks}</strong></div>
                <div><span>Carrying item</span><strong>{robot.carryingItem ? 'Yes' : 'No'}</strong></div>
                <div><span>Attention</span><strong>{robot.possibleDeadlock ? 'Possible deadlock' : robot.needsAttention ? 'Waiting for a route' : 'None'}</strong></div>
              </div>
            )}

            {/* PROGRESS */}
            <div className="progress-block">
              <div className="progress-label">
                <span>
                  {main
                    ? 'FLEET TASK COMPLETION'
                    : live
                      ? 'DELIVERIES COMPLETED'
                      : 'ROUTE COMPLETION'}
                </span>

                <strong
                  style={{
                    color: main
                      ? selectedRobotColor
                      : undefined,
                  }}
                >
                  {percent}%
                </strong>
              </div>

              <div
                className="progress-track"
                role="progressbar"
                aria-label="Simulation progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  style={{
                    width: `${percent}%`,
                    background: main
                      ? selectedRobotColor
                      : undefined,
                  }}
                />
              </div>

              <div className="progress-caption">
                {main
                  ? `${completedCount} of ${live ? snapshot?.tasks.length ?? 0 : fleet.robots.length} deliveries completed`
                  : live
                    ? 'Task completion comes from backend status.'
                    : 'Path playback for presentation'}
              </div>
            </div>

            <div className="side-note">
              {main && !live
                ? 'Three-robot demo with local collision prevention.'
                : live
                  ? 'Live playback advances the selected warehouse.'
                  : 'Local playback does not update live warehouse runs.'}
            </div>
          </aside>
        </div>

        {live && <div id="workspace-deliveries" role="tabpanel" aria-labelledby="tab-deliveries"
          hidden={workspace !== 'deliveries'} tabIndex={0}>
        {snapshot ? (
          <section className="panel task-panel" id="deliveries" aria-label="Delivery tasks">
            <div className="panel-head"><div><h2>Delivery tasks</h2><p>Persisted task status and robot assignments</p></div>
              <button disabled={!!assignmentBlocked} aria-describedby={assignmentBlocked ? 'assignment-help' : undefined}
                onClick={() => updateLive(api.assignNext, (before, after) => {
                  const assigned = after.assignments.find(item => !before.assignments.some(previous => previous.id === item.id));
                  if (assigned) setNotice(`Robot R${assigned.robotId} assigned to task ${assigned.taskId.slice(0, 8)}.`);
                })}>Assign next task</button>
            </div>
            {assignmentBlocked && <p id="assignment-help" className="controls-help">{assignmentBlocked}</p>}
            <form className="task-form" onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const parse = (name: string): Position => { const [row, column] = String(data.get(name)).split(',').map(Number); return { row, column }; };
              updateLive(w => api.addTask(w, parse('pickup'), parse('dropoff'), Number(data.get('load')), Number(data.get('priority'))),
                (before, after) => {
                  const created = after.tasks.find(item => !before.tasks.some(previous => previous.id === item.id));
                  if (created) {
                    setNewTaskId(created.id);
                    setNotice(`Delivery ${created.id.slice(0, 8)} created. Assign a robot to start it.`);
                  }
                });
            }}>
              <label>Pickup<select name="pickup" required disabled={busy || playing}>{snapshot.cells.filter(c => c.type === 'Pickup').map(c => <option key={key(c.position)} value={key(c.position)}>{key(c.position)}</option>)}</select></label>
              <label>Dropoff<select name="dropoff" required disabled={busy || playing}>{snapshot.cells.filter(c => c.type === 'Dropoff').map(c => <option key={key(c.position)} value={key(c.position)}>{key(c.position)}</option>)}</select></label>
              <label>Load<input name="load" type="number" min="1" max="1000" defaultValue="2" required disabled={busy || playing} /></label>
              <label>Priority<input name="priority" type="number" min="0" max="10" defaultValue="1" required disabled={busy || playing} /></label>
              <button disabled={busy || playing || !snapshot.cells.some(c => c.type === 'Pickup') ||
                !snapshot.cells.some(c => c.type === 'Dropoff')}>Add delivery task</button>
            </form>
            {manualTask && (
              <ManualAssignment key={`${snapshot.id}/${manualTask.id}`} snapshot={snapshot}
                taskId={manualTask.id} blocked={!!assignmentBlocked} onClose={() => setManualTaskId('')}
                onAssign={robotId => updateLive(w => api.assign(w, manualTask.id, robotId), () => {
                  setManualTaskId('');
                  setNotice(`Robot R${robotId} assigned to task ${manualTask.id.slice(0, 8)}.`);
                })} />
            )}
            <div className="task-table-scroll"><table className="task-table"><thead><tr><th>Task</th><th>Pickup → dropoff</th><th>Load</th><th>Priority</th><th>Robot</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{[...snapshot.tasks].sort((a, b) => Number(b.id === newTaskId) - Number(a.id === newTaskId)).map(t => {
                const a = snapshot.assignments.find(x => x.taskId === t.id);
                return <tr key={t.id} className={t.id === newTaskId ? 'task-new' : undefined}>
                  <td>{t.id.slice(0, 8)}{t.id === newTaskId && <small className="task-new-label">New</small>}</td>
                  <td>{key(t.pickup)} → {key(t.dropoff)}</td><td>{t.load}</td><td>{t.priority}</td>
                  <td>{a ? 'R' + a.robotId : 'Unassigned'}</td>
                  <td><span className="task-status" data-status={t.status}>{t.status === 'InProgress' ? 'In progress' : t.status}</span></td><td>
                  {t.status === 'Pending' && <button disabled={!!assignmentBlocked}
                    onClick={() => setManualTaskId(t.id)}>Choose robot</button>}
                  {['Pending', 'Assigned'].includes(t.status) && <button disabled={busy || playing} onClick={() => updateLive(w => api.taskAction(w, t.id, 'cancel'))}>Cancel</button>}
                  {['Assigned', 'InProgress'].includes(t.status) && <button disabled={busy || playing} onClick={() => updateLive(w => api.taskAction(w, t.id, 'fail'))}>Mark failed</button>}
                </td></tr>;
              })}</tbody></table></div>
          </section>
        ) : <section className="panel deliveries-empty" aria-label="Delivery tasks">
          <span className="mode-icon"><Icon name="grid" /></span>
          <h2>No warehouse selected</h2>
          <p>Use the warehouse selector above, or create a live demo to add and assign deliveries.</p>
        </section>}
        </div>}

        {/* FOOTER */}
        <footer>
          <span>
            Warehouse/OS
          </span>

          <span>
            SDE Maniacs · Runtime Terror
          </span>
        </footer>
      </main>
    </div>
  );
}
