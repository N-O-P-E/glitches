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

export const SettingsCard = ({ title, status, statusLabel, headerRight, children, className }: SettingsCardProps) => (
  <div
    className={`rounded-card w-full overflow-hidden border${className ? ` ${className}` : ''}`}
    style={{
      background: 'rgba(255, 255, 255, 0.03)',
      backdropFilter: 'blur(20px) saturate(1.4)',
      WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
      borderColor: 'rgba(255, 255, 255, 0.07)',
      boxShadow: '0 4px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)',
    }}>
    <div className="card-header">
      {status && <StatusDot status={status} />}
      <span className="card-header-title">{title}</span>
      {statusLabel && <span className="card-header-status">{statusLabel}</span>}
      {headerRight && <div className="ml-auto flex items-center gap-[var(--nope-space-sm)]">{headerRight}</div>}
    </div>
    {children}
  </div>
);
