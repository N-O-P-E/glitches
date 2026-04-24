import { GATED_THEME_FAMILIES, useIsSuperAdmin } from '@extension/shared';
import { useEffect, useState } from 'react';

type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';

// Labels use the neutral names; ask-phill / strix stay as the storage values
// for back-compat. Gated families are filtered out of the paintbrush cycle
// for non-super-admins via GATED_THEME_FAMILIES.
const THEME_FAMILIES: { value: ThemeFamily; label: string; accent: string }[] = [
  { value: 'classic', label: 'Classic', accent: '#0070f3' },
  { value: 'ask-phill', label: 'Ink', accent: '#e5202c' },
  { value: 'mission-control', label: 'Mission Control', accent: '#5cead4' },
  { value: 'field-manual', label: 'Field Manual', accent: '#b86e1d' },
  { value: 'observatory', label: 'Observatory', accent: '#a78bfa' },
  { value: 'strix', label: 'Voltage', accent: '#ffdb32' },
];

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

const SUPPORT_EMAIL = 'info@studionope.nl';

export const Footer = () => {
  const [family, setFamily] = useState<ThemeFamily>('classic');
  const [hideBranding, setHideBranding] = useState(false);
  const isSuperAdmin = useIsSuperAdmin();
  const time = useLiveClock();
  const city = cityFromTimezone();
  const visibleFamilies = isSuperAdmin
    ? THEME_FAMILIES
    : THEME_FAMILIES.filter(f => !GATED_THEME_FAMILIES.has(f.value));

  useEffect(() => {
    chrome.storage.local.get(['themeFamily', 'hideThemeBranding'], result => {
      setFamily((result.themeFamily as ThemeFamily | undefined) ?? 'classic');
      setHideBranding(result.hideThemeBranding === true);
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('themeFamily' in changes) setFamily((changes.themeFamily.newValue as ThemeFamily) ?? 'classic');
      if ('hideThemeBranding' in changes) setHideBranding(changes.hideThemeBranding.newValue === true);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const cycleFamily = () => {
    const list = visibleFamilies;
    const i = list.findIndex(f => f.value === family);
    // If the current family isn't in the visible set (shouldn't happen —
    // applyTheme.ts normalises on load — but be defensive), start from 0.
    const next = list[i < 0 ? 0 : (i + 1) % list.length].value;
    chrome.storage.local.set({ themeFamily: next });
    chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family: next } }).catch(() => {});
  };

  const currentLabel = (THEME_FAMILIES.find(f => f.value === family)?.label ?? 'Classic').toUpperCase();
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
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: 'var(--nope-accent-green)',
                boxShadow: '0 0 6px var(--nope-accent-green)',
              }}
            />
            <span style={{ color: 'var(--nope-text-secondary)' }}>Connected</span>
          </span>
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
            href={`mailto:${SUPPORT_EMAIL}?subject=Glitches%20%E2%80%94%20feature%20request`}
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
            href={`mailto:${SUPPORT_EMAIL}?subject=Glitches%20%E2%80%94%20hello`}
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
          <span aria-hidden className="mx-1" style={{ color: 'var(--nope-border)' }}>
            ·
          </span>
          <span
            className="hidden items-center gap-1.5 md:inline-flex"
            style={{
              fontFamily: 'var(--nope-font-mono)',
              fontSize: 10,
              letterSpacing: '0.08em',
              color: 'var(--nope-text-tertiary)',
            }}>
            <span style={{ color: 'var(--nope-accent)' }}>{hideBranding ? 'NOPE' : currentLabel}</span>
            {version && (
              <>
                <span aria-hidden style={{ color: 'var(--nope-border)' }}>
                  ·
                </span>
                <span>v{version}</span>
              </>
            )}
          </span>
          <button
            onClick={cycleFamily}
            className="cursor-pointer rounded-md p-1.5 transition-colors"
            style={{ color: 'var(--nope-text-tertiary)', background: 'transparent', border: 'none' }}
            onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--nope-accent)')}
            onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--nope-text-tertiary)')}
            aria-label={`Theme: ${currentLabel} — click to cycle`}
            title={`${currentLabel} · click to cycle`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M19.25 12.75V3.75C19.25 3.19772 18.8023 2.75 18.25 2.75H11.5L10 4.75L8.5 2.75H5.75C5.19772 2.75 4.75 3.19771 4.75 3.75V12.75C4.75 13.3023 5.19772 13.75 5.75 13.75H9.75L9.42705 18.7557C9.33117 20.2419 10.5107 21.5 12 21.5C13.4893 21.5 14.6688 20.2419 14.5729 18.7557L14.25 13.75H18.25C18.8023 13.75 19.25 13.3023 19.25 12.75Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M4.75 10.25H19.25"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </footer>
  );
};
