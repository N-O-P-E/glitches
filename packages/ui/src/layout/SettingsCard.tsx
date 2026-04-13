import { StatusDot } from '../primitives/StatusDot';
import type { StatusDotStatus } from '../primitives/StatusDot';
import type React from 'react';

export interface SettingsCardProps {
  title: string;
  status?: StatusDotStatus;
  statusLabel?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const SettingsCard = ({ title, status, statusLabel, headerRight, children, className }: SettingsCardProps) => {
  const hasBody = Boolean(children);

  return (
    <div
      className={`w-full overflow-hidden border${className ? ` ${className}` : ''}`}
      style={{
        background: 'var(--nope-bg-secondary)',
        borderColor: 'var(--nope-border)',
        borderRadius: 'var(--nope-card-radius)',
      }}>
      <div className="card-header" style={{ borderBottom: hasBody ? '1px solid var(--nope-border)' : 'none' }}>
        {status && <StatusDot status={status} />}
        <span className="card-header-title">{title}</span>
        {statusLabel && <span className="card-header-status">{statusLabel}</span>}
        {headerRight && <div className="ml-auto flex items-center gap-[var(--nope-space-sm)]">{headerRight}</div>}
      </div>
      {children}
    </div>
  );
};
