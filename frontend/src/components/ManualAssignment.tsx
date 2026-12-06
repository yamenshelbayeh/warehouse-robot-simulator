import { useEffect, useState } from 'react';
import { api, type RobotView, type WarehouseSnapshot } from '../api';

function robotStatus(robot: RobotView, eligible: boolean) {
  if (!robot.enabled) return 'Disabled';
  if (robot.carryingItem) return `${robot.state}, carrying cargo`;
  if (robot.state !== 'Idle') return robot.state;
  return eligible ? 'Available' : 'Ineligible';
}

export default function ManualAssignment({ snapshot, taskId, blocked, onAssign, onClose }: {
  snapshot: WarehouseSnapshot;
  taskId: string;
  blocked: boolean;
  onAssign: (robotId: number) => void;
  onClose: () => void;
}) {
  const [robotId, setRobotId] = useState('');
  const [options, setOptions] = useState<{ revision: number; eligibleRobotIds: number[] }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { id, revision, robots } = snapshot;

  useEffect(() => {
    let active = true;
    setError('');
    void api.assignmentOptions(id, taskId).then(result => {
      if (!active) return;
      setOptions(result);
      if (result.revision !== revision) setError('The warehouse changed. Refresh the snapshot and check eligibility again.');
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : String(failure));
    });
    return () => { active = false; };
  }, [id, taskId, revision, attempt]);

  const eligible = options?.revision === revision ? options.eligibleRobotIds : [];
  const loading = !error && options?.revision !== revision;
  const canAssign = !blocked && !loading && !error && eligible.includes(Number(robotId));

  return (
    <form className="task-form" aria-label="Manual robot assignment" onSubmit={event => {
      event.preventDefault();
      if (canAssign) onAssign(Number(robotId));
    }}>
      <label>Robot for task {taskId.slice(0, 8)}
        <select value={robotId} onChange={event => setRobotId(event.target.value)} disabled={blocked || loading || !!error}>
          <option value="">Choose a robot</option>
          {robots.map(robot => (
            <option key={robot.id} value={robot.id} disabled={!eligible.includes(robot.id)}>
              R{robot.id} · {robotStatus(robot, eligible.includes(robot.id))} · {robot.battery}% · capacity {robot.capacity}
            </option>
          ))}
        </select>
      </label>
      <button disabled={!canAssign}>Assign selected robot</button>
      <button type="button" onClick={onClose}>Close assignment</button>
      <span role={error ? 'alert' : 'status'}>
        {error || (loading ? 'Checking robot eligibility…' : eligible.length ? 'Select an available robot.' : 'No eligible robots for this delivery.')}
      </span>
      {error && <button type="button" disabled={blocked} onClick={() => setAttempt(value => value + 1)}>Check again</button>}
    </form>
  );
}
