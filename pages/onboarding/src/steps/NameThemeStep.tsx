import { applyTheme } from '../lib/applyTheme';
import { resolveFamilyLabel, useIsSuperAdmin } from '@extension/shared';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

interface NameThemeStepProps {
  onNext: () => void;
}

// Mirror of THEME_FAMILIES from pages/options/src/cards/ThemeCard.tsx. The
// options page owns the canonical list; this onboarding step duplicates it
// so the tour stays self-contained. Keep these in sync when a new family
// is added — there's a test that would be nice to add (TODO) that diffs
// this list against the options card.
type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';

const THEME_FAMILIES: { value: ThemeFamily; label: string; blurb: string; accent: string }[] = [
  { value: 'classic', label: 'Classic', blurb: 'Neutral Nope default', accent: '#0070f3' },
  { value: 'ask-phill', label: 'Ink', blurb: 'Editorial, cream & signature red', accent: '#e5202c' },
  { value: 'mission-control', label: 'Console', blurb: 'Console, phosphor cyan', accent: '#5cead4' },
  { value: 'field-manual', label: 'Folio', blurb: 'Editorial, serif, amber', accent: '#b86e1d' },
  { value: 'observatory', label: 'Observatory', blurb: 'Calm space, violet aurora', accent: '#a78bfa' },
  { value: 'strix', label: 'Voltage', blurb: 'High-contrast yellow, Poppins', accent: '#ffdb32' },
];

const THEME_MODES: { value: ThemeMode; label: string; icon: ReactElement }[] = [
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

export default function NameThemeStep({ onNext }: NameThemeStepProps) {
  const [firstName, setFirstName] = useState('');
  const [family, setFamily] = useState<ThemeFamily>('classic');
  const [mode, setMode] = useState<ThemeMode>('auto');
  const [showBranding, setShowBranding] = useState(false);
  const isSuperAdmin = useIsSuperAdmin();

  useEffect(() => {
    chrome.storage.local.get(['firstName', 'themeFamily', 'theme', 'showThemeBranding'], result => {
      setFirstName((result.firstName as string | undefined) ?? '');
      setFamily((result.themeFamily as ThemeFamily | undefined) ?? 'classic');
      setMode((result.theme as ThemeMode | undefined) ?? 'auto');
      setShowBranding(result.showThemeBranding === true);
    });

    // Keep the "Pick a theme" selection in sync when the footer paintbrush
    // cycles the family (or when any other surface writes these keys).
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('themeFamily' in changes) {
        setFamily((changes.themeFamily.newValue as ThemeFamily) ?? 'classic');
      }
      if ('theme' in changes) {
        setMode((changes.theme.newValue as ThemeMode) ?? 'auto');
      }
      if ('showThemeBranding' in changes) {
        setShowBranding(changes.showThemeBranding.newValue === true);
      }
      if ('firstName' in changes) {
        setFirstName((changes.firstName.newValue as string | undefined) ?? '');
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // Persist on change. Theme updates propagate to applyTheme's storage listener
  // which live-updates <html data-theme>. No save button needed — matches the
  // AccountCard / ThemeCard pattern.
  const handleNameChange = (value: string) => {
    setFirstName(value);
    const trimmed = value.trim();
    if (trimmed) chrome.storage.local.set({ firstName: trimmed });
    else chrome.storage.local.remove('firstName');
  };

  const selectFamily = (next: ThemeFamily) => {
    setFamily(next);
    applyTheme(next, mode);
    chrome.storage.local.set({ themeFamily: next });
    chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family: next, mode } }).catch(() => {});
  };

  const selectMode = (next: ThemeMode) => {
    setMode(next);
    applyTheme(family, next);
    chrome.storage.local.set({ theme: next });
    chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family, mode: next } }).catch(() => {});
  };

  const toggleShowBranding = (next: boolean) => {
    setShowBranding(next);
    chrome.storage.local.set({ showThemeBranding: next });
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-sm font-semibold uppercase tracking-wider">
          Let’s get you set up
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">What’s your name?</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          We’ll greet you by name inside the extension. You can change this later from Settings.
        </p>
      </div>

      <section className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <div className="border-border border-b p-[var(--nope-card-padding)]">
          <label htmlFor="first-name" className="text-text-primary mb-0.5 block text-sm font-medium">
            First name
          </label>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-sm leading-relaxed">
            How do you like to be greeted?
          </span>
          <input
            id="first-name"
            type="text"
            value={firstName}
            onChange={e => handleNameChange(e.target.value)}
            autoComplete="given-name"
            className="input w-full"
          />
        </div>

        <div className="border-border border-b p-[var(--nope-card-padding)]">
          <span className="text-text-primary mb-0.5 block text-sm font-medium">Pick a theme</span>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-sm leading-relaxed">
            Each family has its own palette and typography. You can cycle them from the footer anytime.
          </span>
          <div className="grid gap-[var(--nope-space-sm)]" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {THEME_FAMILIES.map(f => {
              const active = family === f.value;
              const branded = isSuperAdmin && showBranding;
              const displayLabel = resolveFamilyLabel(f.value, f.label, branded);
              return (
                <button
                  key={f.value}
                  onClick={() => selectFamily(f.value)}
                  title={f.blurb}
                  className="flex cursor-pointer items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-radius-md)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] text-left transition-colors"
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
                  <span className="text-text-primary truncate text-sm font-semibold" style={{ minWidth: 0, flex: 1 }}>
                    {displayLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-border border-b p-[var(--nope-card-padding)]">
          <span className="text-text-primary mb-0.5 block text-sm font-medium">Mode</span>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-sm leading-relaxed">
            Light, dark, or match your system setting.
          </span>
          <div className="flex flex-wrap gap-[var(--nope-space-sm)]">
            {THEME_MODES.map(m => {
              const active = mode === m.value;
              return (
                <button
                  key={m.value}
                  onClick={() => selectMode(m.value)}
                  className="flex cursor-pointer items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-radius-md)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                  style={{
                    background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                    borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-border)',
                    boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                    color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                  }}>
                  {m.icon}
                  <span className="text-sm font-medium">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Super admin only — everyone else gets no footer brand label at
            all, so the toggle would only create confusion. */}
        {isSuperAdmin && (
          <div className="flex items-start gap-[var(--nope-space-md)] p-[var(--nope-card-padding)]">
            <div className="min-w-0 flex-1">
              <span className="text-text-primary block text-sm font-medium">Show theme branding</span>
              <span className="text-text-tertiary mt-0.5 block text-sm leading-relaxed">
                Super admin only. Surfaces the active theme name in the footer instead of the Studio N.O.P.E. mark.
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
      </section>

      <nav className="mt-[var(--nope-space-lg)] flex w-full items-center justify-end">
        <button onClick={onNext} disabled={!firstName.trim()} className="btn btn-primary">
          Continue
        </button>
      </nav>
    </div>
  );
}
