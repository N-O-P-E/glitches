import { resolveFamilyLabel, useIsSuperAdmin } from '@extension/shared';
import { SettingsCard } from '@extension/ui';
import { forwardRef, useState, useEffect } from 'react';

// Mirror of THEME_FAMILIES / THEME_MODES from pages/side-panel/src/useTheme.ts.
// Duplicated here because the options page does not depend on the side-panel package.
type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';

const THEME_FAMILIES: { value: ThemeFamily; label: string; blurb: string; preview: string; accent: string }[] = [
  { value: 'classic', label: 'Classic', blurb: 'Neutral Nope default', preview: 'dark', accent: '#0070f3' },
  {
    value: 'ask-phill',
    label: 'Ink',
    blurb: 'Editorial, cream & signature red',
    preview: 'ask-phill-light',
    accent: '#e5202c',
  },
  {
    value: 'mission-control',
    label: 'Console',
    blurb: 'Console, phosphor cyan',
    preview: 'mission-control-dark',
    accent: '#5cead4',
  },
  {
    value: 'field-manual',
    label: 'Folio',
    blurb: 'Editorial, serif, amber',
    preview: 'field-manual-light',
    accent: '#b86e1d',
  },
  {
    value: 'observatory',
    label: 'Observatory',
    blurb: 'Calm space, violet aurora',
    preview: 'observatory-dark',
    accent: '#a78bfa',
  },
  {
    value: 'strix',
    label: 'Voltage',
    blurb: 'High-contrast yellow, Poppins',
    preview: 'strix-dark',
    accent: '#ffdb32',
  },
];

const THEME_MODES: { value: ThemeMode; label: string; icon: JSX.Element }[] = [
  {
    value: 'auto',
    label: 'Auto',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M12 8C14.2091 8 16 9.79086 16 12C16 14.2091 14.2091 16 12 16V21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3V8ZM12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16V8Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  {
    value: 'dark',
    label: 'Dark',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
        <path
          d="M18.25 15.749C14.316 15.749 11.126 12.388 11.126 8.249C11.126 6.464 11.726 4.824 12.728 3.5C8.124 3.842 4.5 7.67 4.5 12.324C4.5 17.192 8.396 21.124 13.22 21.124C16.543 21.124 19.432 19.282 20.994 16.568C20.148 16.225 19.224 15.749 18.25 15.749Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    value: 'light',
    label: 'Light',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="5.25" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

const isSystemLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;

const resolveDataTheme = (family: ThemeFamily, mode: ThemeMode): string => {
  const resolved = mode === 'auto' ? (isSystemLight() ? 'light' : 'dark') : mode;
  return family === 'classic' ? resolved : `${family}-${resolved}`;
};

const applyThemeToDocument = (family: ThemeFamily, mode: ThemeMode) => {
  document.documentElement.setAttribute('data-theme', resolveDataTheme(family, mode));
};

const migrateLegacy = (extensionTheme?: string): ThemeFamily => {
  if (extensionTheme === 'ask-phill' || extensionTheme === 'strix') return extensionTheme;
  return 'classic';
};

const ThemeCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [family, setFamily] = useState<ThemeFamily>('classic');
  const [mode, setMode] = useState<ThemeMode>('auto');
  // Footer branding is off by default for everyone; only super admins see
  // the opt-in toggle. Stored under the new `showThemeBranding` key.
  const [showBranding, setShowBranding] = useState(false);
  const isSuperAdmin = useIsSuperAdmin();

  useEffect(() => {
    chrome.storage.local.get(['themeFamily', 'theme', 'extensionTheme', 'showThemeBranding'], result => {
      const storedFamily = result.themeFamily as ThemeFamily | undefined;
      const storedMode = (result.theme as ThemeMode | undefined) ?? 'auto';
      const resolvedFamily = storedFamily ?? migrateLegacy(result.extensionTheme as string | undefined);
      setFamily(resolvedFamily);
      setMode(storedMode);
      setShowBranding(result.showThemeBranding === true);
      applyThemeToDocument(resolvedFamily, storedMode);
    });

    // Sync with storage changes (e.g. side-panel paintbrush cycling the family)
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('themeFamily' in changes) {
        const next = (changes.themeFamily.newValue as ThemeFamily) ?? 'classic';
        setFamily(next);
        // applyThemeToDocument is handled by the other effect that depends on `family`/`mode`
      }
      if ('theme' in changes) {
        const next = (changes.theme.newValue as ThemeMode) ?? 'auto';
        setMode(next);
      }
      if ('showThemeBranding' in changes) {
        setShowBranding(changes.showThemeBranding.newValue === true);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // Re-apply to document whenever family/mode changes (keeps page + panel in sync)
  useEffect(() => {
    applyThemeToDocument(family, mode);
  }, [family, mode]);

  const toggleShowBranding = (next: boolean) => {
    setShowBranding(next);
    chrome.storage.local.set({ showThemeBranding: next });
  };

  useEffect(() => {
    if (mode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = () => applyThemeToDocument(family, 'auto');
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [family, mode]);

  const selectFamily = (next: ThemeFamily) => {
    setFamily(next);
    applyThemeToDocument(next, mode);
    chrome.storage.local.set({ themeFamily: next });
    chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family: next, mode } }).catch(() => {});
  };

  const selectMode = (next: ThemeMode) => {
    setMode(next);
    applyThemeToDocument(family, next);
    chrome.storage.local.set({ theme: next });
    chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family, mode: next } }).catch(() => {});
  };

  return (
    <section ref={ref}>
      <SettingsCard title="Theme">
        <div className="card-section">
          <span className="text-text-primary mb-0.5 block text-xs font-medium">Theme family</span>
          <span className="text-text-tertiary text-xxs mb-[var(--nope-space-md)] block leading-relaxed">
            Pick a visual identity. Each family has its own palette, typography, and accent.
          </span>
          <div
            className="mb-[var(--nope-space-lg)] grid gap-[var(--nope-space-sm)]"
            style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {THEME_FAMILIES.map(f => {
              const active = family === f.value;
              const branded = isSuperAdmin && showBranding;
              const displayLabel = resolveFamilyLabel(f.value, f.label, branded);
              return (
                <button
                  key={f.value}
                  onClick={() => selectFamily(f.value)}
                  title={f.blurb}
                  className="group flex cursor-pointer items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-radius-md)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] text-left transition-colors"
                  style={{
                    background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                    borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-border)',
                    boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                    minWidth: 0,
                  }}>
                  <span
                    aria-hidden
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 999,
                      background: f.accent,
                      boxShadow: `0 0 6px ${f.accent}`,
                      flex: 'none',
                    }}
                  />
                  <span className="text-text-primary truncate text-xs font-semibold" style={{ minWidth: 0, flex: 1 }}>
                    {displayLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="text-text-primary mb-0.5 block text-xs font-medium">Mode</span>
          <span className="text-text-tertiary text-xxs mb-[var(--nope-space-md)] block leading-relaxed">
            Light, dark, or match your system setting.
          </span>
          <div className="flex flex-wrap gap-[var(--nope-space-sm)]">
            {THEME_MODES.map(m => {
              const active = mode === m.value;
              return (
                <button
                  key={m.value}
                  onClick={() => selectMode(m.value)}
                  className="relative flex cursor-pointer items-center gap-[var(--nope-space-sm)] overflow-hidden rounded-[var(--nope-radius-md)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                  style={{
                    background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                    borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-border)',
                    boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                    color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                  }}>
                  <span className="relative z-[1]">{m.icon}</span>
                  <span className="relative z-[1] text-xs font-medium">{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Show theme branding — super admin only. Default is off for
              everyone; super admins can opt in to surface the active theme
              label in every footer on their device. Others never see the
              toggle and the footer always shows the Studio N.O.P.E. mark. */}
          {isSuperAdmin && (
            <div
              className="mt-[var(--nope-space-lg)] flex items-start gap-[var(--nope-space-md)] border-t pt-[var(--nope-space-lg)]"
              style={{ borderColor: 'var(--nope-border)' }}>
              <div className="min-w-0 flex-1">
                <span className="text-text-primary block text-xs font-medium">Show theme branding</span>
                <span className="text-text-tertiary text-xxs mt-0.5 block leading-relaxed">
                  Super admin only. Surfaces the active theme name (Classic / Ink / Voltage …) in the footer instead of
                  the Studio N.O.P.E. mark.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showBranding}
                onClick={() => toggleShowBranding(!showBranding)}
                className="relative flex-shrink-0 cursor-pointer rounded-full transition-colors"
                style={{
                  width: 34,
                  height: 20,
                  background: showBranding ? 'var(--nope-accent)' : 'var(--nope-bg-tertiary)',
                  border: '1px solid var(--nope-border)',
                  padding: 1,
                }}>
                <span
                  aria-hidden
                  className="block rounded-full transition-transform"
                  style={{
                    width: 14,
                    height: 14,
                    background: showBranding ? '#fff' : 'var(--nope-text-tertiary)',
                    transform: showBranding ? 'translateX(14px)' : 'translateX(0)',
                  }}
                />
              </button>
            </div>
          )}
        </div>
      </SettingsCard>
    </section>
  );
});

ThemeCard.displayName = 'ThemeCard';

export { ThemeCard };
