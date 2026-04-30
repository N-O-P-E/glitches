import { forwardRef } from 'react';

interface AboutCardProps {
  className?: string;
  version: string;
}

const AboutCard = forwardRef<HTMLElement, AboutCardProps>(({ className, version }, ref) => (
  <section ref={ref} className={className}>
    <div
      className="w-full overflow-hidden rounded-[var(--nope-card-radius)] border border-border"
      style={{ background: 'var(--nope-bg-secondary)' }}>
      <div className="flex items-center justify-between p-[var(--nope-card-padding)]">
        <span className="text-sm font-medium text-text-primary">Glitches</span>
        <div className="flex items-center gap-[var(--nope-space-md)]">
          <a
            href="https://studionope.nl"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-text-tertiary hover:underline">
            Studio N.O.P.E.
          </a>
          <span className="text-xs text-text-tertiary">v{version}</span>
        </div>
      </div>
    </div>
  </section>
));

AboutCard.displayName = 'AboutCard';

export type { AboutCardProps };
export { AboutCard };
