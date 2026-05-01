import { useEffect, useState } from 'react';

const cityFromTimezone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const last = tz.split('/').pop() ?? tz;
    return last.replace(/_/g, ' ');
  } catch {
    return '';
  }
};

const useLiveClock = (): string => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
};

export const Footer = () => {
  const time = useLiveClock();
  const city = cityFromTimezone();
  const version = (() => {
    try {
      return chrome.runtime.getManifest().version;
    } catch {
      return '';
    }
  })();

  return (
    <footer
      data-footer
      className="fixed bottom-0 left-0 right-0 z-30 border-t"
      style={{
        borderColor: 'var(--nope-border)',
        background: 'color-mix(in srgb, var(--nope-bg-secondary) 85%, transparent)',
        backdropFilter: 'blur(6px)',
      }}>
      <div
        className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-2.5"
        style={{ fontSize: 11, color: 'var(--nope-text-tertiary)' }}>
        <div className="flex items-center gap-2.5">
          <a
            href="https://www.studionope.nl"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors"
            style={{ color: 'var(--nope-text-secondary)' }}
            onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-primary)')}
            onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-secondary)')}>
            © Studio N.O.P.E.
          </a>
          {city && (
            <>
              <span aria-hidden style={{ color: 'var(--nope-border)' }}>
                ·
              </span>
              <span style={{ color: 'var(--nope-text-secondary)' }}>{city}</span>
            </>
          )}
          <span aria-hidden style={{ color: 'var(--nope-border)' }}>
            ·
          </span>
          <span className="tabular-nums" style={{ fontFamily: 'var(--nope-font-mono)' }}>
            {time}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <a
            href="https://glitches.studionope.nl/feature-request"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md px-2 py-1 transition-colors"
            style={{ color: 'var(--nope-text-tertiary)' }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-primary)';
              (e.currentTarget as HTMLAnchorElement).style.background = 'var(--nope-bg-tertiary)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-tertiary)';
              (e.currentTarget as HTMLAnchorElement).style.background = 'transparent';
            }}>
            Request feature
          </a>
          <span aria-hidden style={{ color: 'var(--nope-border)' }}>
            ·
          </span>
          <a
            href="https://glitches.studionope.nl/contact"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md px-2 py-1 transition-colors"
            style={{ color: 'var(--nope-text-tertiary)' }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-primary)';
              (e.currentTarget as HTMLAnchorElement).style.background = 'var(--nope-bg-tertiary)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLAnchorElement).style.color = 'var(--nope-text-tertiary)';
              (e.currentTarget as HTMLAnchorElement).style.background = 'transparent';
            }}>
            Contact us
          </a>
          {version && (
            <>
              <span aria-hidden className="mx-1" style={{ color: 'var(--nope-border)' }}>
                ·
              </span>
              <span
                className="hidden tabular-nums md:inline"
                style={{
                  fontFamily: 'var(--nope-font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.08em',
                  color: 'var(--nope-text-tertiary)',
                }}>
                v{version}
              </span>
            </>
          )}
        </div>
      </div>
    </footer>
  );
};
