import { useRef } from 'react';

export type Workspace = 'overview' | 'simulation' | 'deliveries';
const labels: Record<Workspace, string> = { overview: 'Overview', simulation: 'Simulation', deliveries: 'Deliveries' };

export default function WorkspaceTabs({ live, active, onChange }: {
  live: boolean;
  active: Workspace;
  onChange: (workspace: Workspace) => void;
}) {
  const tabs: Workspace[] = live ? ['overview', 'simulation', 'deliveries'] : ['overview', 'simulation'];
  const group = useRef<HTMLDivElement>(null);

  return (
    <div ref={group} className="workspace-tabs" role="tablist" aria-label="Workspace"
      onKeyDown={event => {
        const index = tabs.indexOf(active);
        const last = tabs.length - 1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
          : event.key === 'ArrowRight' ? (index + 1) % tabs.length
          : event.key === 'ArrowLeft' ? (index + last) % tabs.length : null;
        if (next === null) return;
        event.preventDefault();
        onChange(tabs[next]);
        group.current?.querySelectorAll('button')[next]?.focus();
      }}>
      {tabs.map(tab => (
        <button key={tab} type="button" role="tab" id={`tab-${tab}`}
          aria-controls={`workspace-${tab}`} aria-selected={active === tab}
          tabIndex={active === tab ? 0 : -1} onClick={() => onChange(tab)}>
          {labels[tab]}
        </button>
      ))}
    </div>
  );
}
