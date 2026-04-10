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
        <span style={{ color: 'var(--nope-accent)' }} className="flex-shrink-0">
          {icon}
        </span>
        <h2 className="text-text-primary text-sm font-medium">{title}</h2>
      </div>
      <div className="border-border bg-bg divide-border divide-y overflow-hidden rounded-[var(--nope-card-radius)] border">
        {children}
      </div>
    </section>
  );
}
