import { forwardRef } from 'react';

interface AboutCardProps {
  className?: string;
  version: string;
}

const AboutCard = forwardRef<HTMLElement, AboutCardProps>(({ className, version }, ref) => (
  <section ref={ref} className={className}>
    <div
      className="border-border w-full overflow-hidden rounded-[var(--nope-card-radius)] border"
      style={{ background: 'var(--nope-bg-secondary)' }}>
      <div className="flex items-center justify-between p-[var(--nope-card-padding)]">
        <span className="text-text-primary text-sm font-medium">Visual Issue Reporter</span>
        <div className="flex items-center gap-[var(--nope-space-md)]">
          <a
            href="https://studionope.nl"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-tertiary text-xs hover:underline">
            Studio N.O.P.E.
          </a>
          <span className="text-text-tertiary text-xs">v{version}</span>
        </div>
      </div>
    </div>
  </section>
));

AboutCard.displayName = 'AboutCard';

export type { AboutCardProps };
export { AboutCard };
