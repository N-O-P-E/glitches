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

// Welcome footer matches the marketing site palette: navy background, purple
// link accents, DM Sans. No paintbrush here — theming happens in onboarding.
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

  const linkBase: React.CSSProperties = {
    color: 'rgba(241, 245, 249, 0.45)',
    fontFamily: "'DM Sans', sans-serif",
  };

  return (
    <footer
      data-footer
      className="fixed bottom-0 left-0 right-0 z-30 border-t"
      style={{
        borderColor: 'rgba(148, 163, 184, 0.15)',
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(6px)',
      }}>
      {/* Matches the welcome content container (max-w-6xl + px-6) so the
          footer left/right align with the feature grid and hero CTAs above. */}
      <div
        className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-2.5"
        style={{ fontSize: 11, color: 'rgba(241, 245, 249, 0.45)', fontFamily: "'DM Sans', sans-serif" }}>
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: '#4ade80',
                boxShadow: '0 0 6px #4ade80',
              }}
            />
            <span style={{ color: '#f1f5f9' }}>Connected</span>
          </span>
          {city && (
            <>
              <span aria-hidden style={{ color: 'rgba(148, 163, 184, 0.25)' }}>
                ·
              </span>
              <span style={{ color: '#f1f5f9' }}>{city}</span>
            </>
          )}
          <span aria-hidden style={{ color: 'rgba(148, 163, 184, 0.25)' }}>
            ·
          </span>
          <span className="tabular-nums" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
            {time}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <a
            href="https://glitches.studionope.nl/feature-request"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md px-2 py-1 transition-colors"
            style={linkBase}
            onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = '#a78bfa')}
            onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = 'rgba(241, 245, 249, 0.45)')}>
            Request feature
          </a>
          <span aria-hidden style={{ color: 'rgba(148, 163, 184, 0.25)' }}>
            ·
          </span>
          <a
            href="https://glitches.studionope.nl/contact"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md px-2 py-1 transition-colors"
            style={linkBase}
            onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = '#a78bfa')}
            onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = 'rgba(241, 245, 249, 0.45)')}>
            Contact us
          </a>
          {version && (
            <>
              <span aria-hidden className="mx-1" style={{ color: 'rgba(148, 163, 184, 0.25)' }}>
                ·
              </span>
              <span
                className="hidden items-center gap-1.5 md:inline-flex"
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: 10,
                  letterSpacing: '0.08em',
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
