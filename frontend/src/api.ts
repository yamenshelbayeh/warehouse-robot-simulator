import { finalWarehouseLayout } from './data/warehouseLayout';

// These shapes mirror backend/Warehouse.Api/Contracts/WarehouseSnapshot.cs.
export type Position = { row: number; column: number };
export type CellView = { position: Position; type: string };
export type RobotView = { id: number; position: Position; state: string; battery: number; enabled: boolean; capacity: number; carryingItem: boolean; waitTicks: number; needsAttention: boolean; possibleDeadlock: boolean };
export type TaskView = { id: string; pickup: Position; dropoff: Position; load: number; priority: number; status: string };
export type WarehouseSnapshot = {
  id: string; name: string; rows: number; columns: number; tick: number; revision: number;
  cells: CellView[]; robots: RobotView[]; tasks: TaskView[];
  assignments: { id: string; taskId: string; robotId: number; assignedAtTick: number; endedAtTick: number | null; active: boolean }[];
  reservations: { tick: number; robotId: number; from: Position; to: Position }[];
};
export type WarehouseSummary = Pick<WarehouseSnapshot, 'id'|'name'|'rows'|'columns'|'tick'|'revision'>;

export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const result = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) {
    const problem = await result.json().catch(() => ({}));
    throw new ApiError(result.status, problem.code ?? problem.title ?? 'request_failed',
      problem.detail ?? `API request failed (${result.status}).`);
  }
  if (!result.headers.get('content-type')?.includes('application/json'))
    throw new Error('The API returned a web page. Check VITE_API_BASE_URL and the backend address.');
  return result.json() as Promise<T>;
}
export const api = {
  ready: () => request<{status: string}>('/health/ready'),
  warehouses: () => request<WarehouseSummary[]>('/api/warehouses/'),
  warehouse: (id: string) => request<WarehouseSnapshot>(`/api/warehouses/${id}`),
  tick: (w: WarehouseSnapshot) => request<WarehouseSnapshot>(`/api/warehouses/${w.id}/ticks`, 'POST', { expectedRevision: w.revision }),
  assignNext: (w: WarehouseSnapshot) => request<WarehouseSnapshot>(`/api/warehouses/${w.id}/tasks/assign-next`, 'POST', { expectedRevision: w.revision }),
  addTask: (w: WarehouseSnapshot, pickup: Position, dropoff: Position, load: number, priority: number) =>
    request<WarehouseSnapshot>(`/api/warehouses/${w.id}/tasks`, 'POST', { expectedRevision: w.revision, pickup, dropoff, load, priority }),
  taskAction: (w: WarehouseSnapshot, taskId: string, action: 'cancel' | 'fail') =>
    request<WarehouseSnapshot>(`/api/warehouses/${w.id}/tasks/${taskId}/${action}`, 'POST', { expectedRevision: w.revision }),
  createMainWarehouse: () => request<WarehouseSnapshot>('/api/warehouses/', 'POST', {
    name: `Main Warehouse ${new Date().toLocaleString()}`,
    rows: finalWarehouseLayout.rows, columns: finalWarehouseLayout.columns,
    cells: [
      ...finalWarehouseLayout.shelves.map(position => ({ position, type: 'Shelf' })),
      ...finalWarehouseLayout.pickups.map(position => ({ position, type: 'Pickup' })),
      ...finalWarehouseLayout.dropoffs.map(position => ({ position, type: 'Dropoff' })),
    ],
    robots: finalWarehouseLayout.robotStarts.map(position => ({ position, battery: 100, capacity: 5 })),
    tasks: finalWarehouseLayout.pickups.map((pickup, i) => ({
      pickup, dropoff: finalWarehouseLayout.dropoffs[i], load: 2, priority: 3 - i,
    })),
    assignTasks: true,
  }),
  async createDeliveryDemo(): Promise<WarehouseSnapshot> {
    // Same 1x5 delivery sequence as backend/demo-api.ps1, but without advancing ticks.
    let w = await request<WarehouseSnapshot>('/api/warehouses/', 'POST', {
      name: `Frontend demo ${new Date().toLocaleString()}`, rows: 1, columns: 5,
      cells: [
        { position: { row: 0, column: 1 }, type: 'Pickup' },
        { position: { row: 0, column: 4 }, type: 'Dropoff' },
      ],
    });
    w = await request<WarehouseSnapshot>(`/api/warehouses/${w.id}/robots`, 'POST', {
      expectedRevision: w.revision, position: { row: 0, column: 0 }, battery: 100, capacity: 5,
    });
    w = await request<WarehouseSnapshot>(`/api/warehouses/${w.id}/tasks`, 'POST', {
      expectedRevision: w.revision, pickup: { row: 0, column: 1 },
      dropoff: { row: 0, column: 4 }, load: 2, priority: 1,
    });
    const task = w.tasks[0];
    if (!task) throw new Error('The API returned a warehouse without its new task.');
    return request<WarehouseSnapshot>(`/api/warehouses/${w.id}/tasks/${task.id}/assign`, 'POST', {
      expectedRevision: w.revision,
    });
  },
};
