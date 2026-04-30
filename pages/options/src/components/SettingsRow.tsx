import type { ReactNode } from 'react';

interface SettingsRowProps {
  label: string;
  description?: string;
  children?: ReactNode;
}

export default function SettingsRow({ label, description, children }: SettingsRowProps) {
  return (
    <div className="flex items-center justify-between gap-[var(--nope-space-lg)] p-[var(--nope-card-padding)]">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">{label}</p>
        {description && <p className="mt-0.5 text-xs text-text-tertiary">{description}</p>}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}
