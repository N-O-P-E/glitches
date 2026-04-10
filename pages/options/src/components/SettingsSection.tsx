import type { ReactNode } from 'react';

interface SettingsSectionProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}

export default function SettingsSection({ icon, title, children }: SettingsSectionProps) {
  return (
    <section className="flex flex-col gap-[var(--nope-space-md)]">
      <div className="flex items-center gap-[var(--nope-space-sm)]">
        <span className="text-text-tertiary flex-shrink-0">{icon}</span>
        <h2
          className="text-text-tertiary text-xs font-medium uppercase"
          style={{ letterSpacing: 'var(--nope-tracking-wide)' }}>
          {title}
        </h2>
      </div>
      <div className="border-border bg-bg divide-border divide-y overflow-hidden rounded-[var(--nope-card-radius)] border">
        {children}
      </div>
    </section>
  );
}
