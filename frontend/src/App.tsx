
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  ApiError,
  type Position,
  type WarehouseSnapshot,
} from './api';
import Warehouse3D from './components/warehouse/Warehouse3D';
import ManualAssignment from './components/ManualAssignment';
import { finalWarehouseLayout } from './data/warehouseLayout';
import {
  advanceFleet,
  createInitialFleet,
  fleetFinished,
} from './data/fleetSimulation';
import './style.css';

type Mode = 'demo' | 'live';
type ViewMode = '2d' | '3d' | 'main';

const ROBOT_COLORS: Record<string, string> = {
  R1: '#b4233a',
  R2: '#2563eb',
  R3: '#16a085',
};

const DEFAULT_COLOR = '#b4233a';

function getRobotColor(id: string): string {
  return ROBOT_COLORS[id] ?? DEFAULT_COLOR;
}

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
  name: 'play' | 'pause' | 'step' | 'reset';
}) {
  const paths = {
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

function RobotIcon({
  large = false,
  color = DEFAULT_COLOR,
}: {
  large?: boolean;
  color?: string;
}) {
  return (
    <svg
      className={`robot-svg ${large ? 'large' : ''}`}
      viewBox="0 0 80 80"
      role="img"
      aria-label="Warehouse robot"
    >
      <ellipse
        cx="40"
        cy="69"
        rx="24"
        ry="5"
        fill="#4f1020"
        opacity=".16"
      />

      <rect
        x="12"
        y="35"
        width="8"
        height="24"
        rx="3"
        fill="#5e6878"
      />

      <rect
        x="60"
        y="35"
        width="8"
        height="24"
        rx="3"
        fill="#5e6878"
      />

      <rect
        x="16"
        y="19"
        width="48"
        height="44"
        rx="12"
        fill={color}
        stroke={color}
        strokeWidth="2"
      />

      <rect
        x="24"
        y="13"
        width="32"
        height="10"
        rx="5"
        fill={color}
      />

      <rect
        x="22"
        y="28"
        width="36"
        height="25"
        rx="8"
        fill="#fff5f5"
      />

      <circle
        cx="32"
        cy="39"
        r="4"
        fill={color}
      />

      <circle
        cx="48"
        cy="39"
        r="4"
        fill={color}
      />

      <path
        d="M34 47q6 5 12 0"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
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
    <div style={{ padding: '16px 24px' }}>
      <div
        className="section-divider-title"
        style={{ margin: '0 0 12px' }}
      >
        SELECT A ROBOT
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {robots.map(robot => {
          const color = getRobotColor(robot.id);
          const selected = robot.id === selectedId;

          return (
            <button
              key={robot.id}
              type="button"
              onClick={() => onSelect(robot.id)}
              style={{
                padding: '10px 15px',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 750,
                border: `1px solid ${color}`,
                background: selected ? color : '#ffffff',
                color: selected ? '#ffffff' : color,
                transition: 'all 0.2s ease',
              }}
            >
              {robot.id}
              {' · '}
              {robot.phase}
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
    : Array.from(demoShelves, cell => {
        const [row, column] = cell
          .split(',')
          .map(Number);

        return { row, column };
      });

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

  // ========================================
  // APPLICATION INTERFACE
  // ========================================

  return (
    <div className="app">
      <div className="accent-line" />

      {/* HEADER */}
      <header className="topbar">
        <div className="topbar-content">
          <div className="branding">
            <span className="brand-icon">▦</span>

            <span>
              <strong>
                WAREHOUSE
                <span className="red">/OS</span>
              </strong>

              <small>
                SDE MANIACS · RUNTIME TERROR
              </small>
            </span>
          </div>

          <div className="header-right">
            <span className="workspace-tag">
              <span className="online-dot" />
              Prototype workspace
            </span>

            <span className="user-avatar">
              RT
            </span>
          </div>
        </div>
      </header>

      <main className="container">
        {/* BREADCRUMBS */}
        <div className="breadcrumbs">
          <span>Workspace</span>
          <span>/</span>
          <strong>Simulation overview</strong>
        </div>

        {/* HERO */}
        <section className="hero">
          <div className="hero-content">
            <span className="hero-eyebrow">
              FLEET CONTROL CENTER · PHASE 2
            </span>

            <h1>
              Warehouse Robot Simulator
            </h1>

            <p>
              Monitor robot navigation in 2D,
              explore 3D environments, and manage
              multiple autonomous warehouse robots.
            </p>
          </div>

          <span className="hero-badge">
            {main && !live
              ? '● LOCAL MULTI-ROBOT DEMO'
              : live
                ? '● LIVE API MODE'
                : '● A* DEMO MODE'}
          </span>
        </section>

        {/* DATA SOURCE */}
        <div className="integration-bar">
          <div>
            <strong>Data source</strong>

            <span>
              Choose local demonstration or live backend data
            </span>
          </div>

          <div className="mode-switch">
            <button
              type="button"
              className={
                mode === 'demo' ? 'active' : ''
              }
              disabled={busy}
              onClick={() => changeMode('demo')}
            >
              Local demo
            </button>

            <button
              type="button"
              className={live ? 'active' : ''}
              disabled={busy}
              onClick={() => changeMode('live')}
            >
              Live backend
            </button>
          </div>
        </div>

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
          className="kpis"
          aria-label="Simulation metrics"
        >
          <div className="kpi">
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
            <span className="kpi-label">
              STATUS
            </span>

            <strong className="state-title">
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

        {/* MAIN DASHBOARD */}
        <div className="dashboard">
          <section className="panel warehouse-panel">
            <div className="panel-head">
              <div>
                <span className="section-eyebrow">
                  01 / MAP MONITOR
                </span>

                <h2>
                  Warehouse visualization
                </h2>

                <p>
                  Robot positions, shelves, stations,
                  and destinations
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
              >
                Main Warehouse
              </button>
            </div>

            {/* MAIN WAREHOUSE */}
            {main ? (
              <div className="warehouse-3d-container">
                <Warehouse3D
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
                />

                <div className="map-footnote">
                  {live ? 'Live snapshot: positions, stations and task states come from the backend. Select a robot in the inspector.' : 'Local multi-robot demo. This view does not change backend data.'}
                </div>
              </div>
            ) : warehouseView === '3d' ? (
              /* ORIGINAL 3D DEMO */
              <div className="warehouse-3d-container">
                <Warehouse3D
                  rows={rows}
                  columns={columns}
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
                <div className="map-toolbar">
                  <div className="toolbar-label">
                    <span className="live-indicator" />
                    FLOOR PLAN · LEVEL 01
                  </div>

                  <div className="map-grid-reference">
                    ORIGIN (0, 0) · ROW / COLUMN
                  </div>
                </div>

                <div className="map-container">
                  <div
                    className="grid-with-labels"
                    style={{
                      gridTemplateColumns:
                        `25px repeat(${columns}, minmax(0, 1fr))`,
                      width:
                        `min(100%,${Math.max(
                          420,
                          columns * 95
                        )}px)`,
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
                                      <RobotIcon />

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
                    Shelf
                  </div>

                  <div>
                    <i className="legend-route" />
                    A* route
                  </div>

                  <div>
                    <i className="legend-finish" />
                    Goal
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
          <aside className="panel operations-panel">
            <div className="panel-head">
              <div>
                <span className="section-eyebrow">
                  02 / FLEET STATUS
                </span>

                <h2>
                  Robot inspector
                </h2>

                <p>
                  Position, state, task and simulation controls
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
                  {inspectorStatus}
                </span>
              </div>
            </div>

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
                    ? inspectorStatus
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

            <div className="side-note">
              {main && !live
                ? 'Local three-robot demo with basic collision prevention. Choose Live backend to use persisted robots and backend algorithms.'
                : live
                  ? 'Live mode calls the ASP.NET Core API and modifies persisted simulation state.'
                  : 'Demo mode uses local example data and does not change the database.'}
            </div>
          </aside>
        </div>

        {live && snapshot && (
          <section className="panel task-panel" aria-label="Delivery tasks">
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
                  <td>{a ? 'R' + a.robotId : 'Unassigned'}</td><td>{t.status === 'InProgress' ? 'In progress' : t.status}</td><td>
                  {t.status === 'Pending' && <button disabled={!!assignmentBlocked}
                    onClick={() => setManualTaskId(t.id)}>Choose robot</button>}
                  {['Pending', 'Assigned'].includes(t.status) && <button disabled={busy || playing} onClick={() => updateLive(w => api.taskAction(w, t.id, 'cancel'))}>Cancel</button>}
                  {['Assigned', 'InProgress'].includes(t.status) && <button disabled={busy || playing} onClick={() => updateLive(w => api.taskAction(w, t.id, 'fail'))}>Mark failed</button>}
                </td></tr>;
              })}</tbody></table></div>
          </section>
        )}

        {/* FOOTER */}
        <footer>
          <span>
            © 2026 SDE Maniacs · Runtime Terror
          </span>

          <span>
            React + TypeScript · Phase 2 / Multi-Robot Simulation
          </span>
        </footer>
      </main>
    </div>
  );
}
