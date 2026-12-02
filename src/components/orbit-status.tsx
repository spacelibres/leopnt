import type { ReactNode } from 'react';
import { Compass, LoaderCircle, RotateCcw } from 'lucide-react';
import './orbit-status.css';

type StateProps = {
  state: 'loading' | 'error' | 'missing';
  title: string;
  description?: string;
  children?: ReactNode;
};

export function OrbitStatus({ state, title, description, children }: StateProps) {
  const Icon = state === 'loading' ? LoaderCircle : state === 'error' ? RotateCcw : Compass;
  return <section className="os-state" data-state={state} role={state === 'loading' ? 'status' : undefined}>
    <div className="os-card">
      <div className="os-emblem" aria-hidden><Icon size={28} strokeWidth={1.5} /></div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
      {children && <div className="os-actions">{children}</div>}
    </div>
  </section>;
}
