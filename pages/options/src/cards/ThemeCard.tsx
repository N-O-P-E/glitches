import { forwardRef, useState, useEffect } from 'react';

// Theme activation codes (same registry as side panel useTheme.ts)
const THEME_CODES: Record<string, { id: string; label: string }> = {
  askphillanything: { id: 'ask-phill', label: 'Ask Phill' },
  pushboundaries: { id: 'strix', label: 'Strix' },
};

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const baseThemes = [
  {
    id: 'dark',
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
    id: 'light',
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

const ThemeCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [baseTheme, setBaseTheme] = useState<'dark' | 'light'>('dark');
  const [activeBrandTheme, setActiveBrandTheme] = useState<string>('default');
  const [unlockedThemes, setUnlockedThemes] = useState<Array<{ id: string; label: string }>>([]);
  const [themeCode, setThemeCode] = useState('');
  const [themeCodeStatus, setThemeCodeStatus] = useState<'idle' | 'success' | 'error' | 'already'>('idle');

  // Load from storage
  useEffect(() => {
    chrome.storage.local.get(['theme', 'extensionTheme', 'unlockedThemes'], result => {
      const savedBrand = result.extensionTheme as string | undefined;
      const savedBase = result.theme as string | undefined;
      if (savedBrand && savedBrand !== 'default') {
        setActiveBrandTheme(savedBrand);
        localStorage.setItem('vir-theme', savedBrand);
      } else if (savedBase === 'light') {
        setBaseTheme('light');
        localStorage.setItem('vir-theme', 'light');
      } else {
        localStorage.removeItem('vir-theme');
      }
      if (Array.isArray(result.unlockedThemes)) {
        setUnlockedThemes(result.unlockedThemes as Array<{ id: string; label: string }>);
      }
    });
  }, []);

  const applyTheme = (themeId: string) => {
    if (themeId === 'light') {
      setBaseTheme('light');
      setActiveBrandTheme('default');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('vir-theme', 'light');
      chrome.storage.local.set({ theme: 'light', extensionTheme: 'default' });
    } else if (themeId === 'dark') {
      setBaseTheme('dark');
      setActiveBrandTheme('default');
      document.documentElement.removeAttribute('data-theme');
      localStorage.removeItem('vir-theme');
      chrome.storage.local.set({ theme: 'dark', extensionTheme: 'default' });
    } else {
      setActiveBrandTheme(themeId);
      document.documentElement.setAttribute('data-theme', themeId);
      localStorage.setItem('vir-theme', themeId);
      chrome.storage.local.set({ extensionTheme: themeId });
    }
  };

  const handleActivateThemeCode = () => {
    const normalized = themeCode.trim().toLowerCase();
    const match = THEME_CODES[normalized];
    if (!match) {
      setThemeCodeStatus('error');
      return;
    }
    const already = unlockedThemes.find(t => t.id === match.id);
    if (already) {
      setThemeCodeStatus('already');
      return;
    }
    const updated = [...unlockedThemes, match];
    setUnlockedThemes(updated);
    chrome.storage.local.set({ unlockedThemes: updated });
    applyTheme(match.id);
    setThemeCodeStatus('success');
    setThemeCode('');
    setTimeout(() => setThemeCodeStatus('idle'), 3000);
  };

  const handleRemoveTheme = (id: string) => {
    const updated = unlockedThemes.filter(t => t.id !== id);
    setUnlockedThemes(updated);
    chrome.storage.local.set({ unlockedThemes: updated });
    if (activeBrandTheme === id) applyTheme('dark');
  };

  const activeThemeId = activeBrandTheme !== 'default' ? activeBrandTheme : baseTheme === 'light' ? 'light' : 'dark';

  return (
    <section ref={ref}>
      <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
        <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
          <span className="text-text-primary text-sm font-medium">Theme</span>
        </div>
        <div className="p-[var(--nope-card-padding)]">
          <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-[11px] leading-relaxed">
            Switch between dark and light mode, or unlock a branded theme.
          </span>
          <div className="mb-[var(--nope-space-lg)] flex flex-wrap gap-[var(--nope-space-sm)]">
            {/* Base themes */}
            {baseThemes.map(t => {
              const active = activeThemeId === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => applyTheme(t.id)}
                  className="relative flex cursor-pointer items-center gap-[var(--nope-space-sm)] overflow-hidden rounded-[var(--nope-radius-lg)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                  style={{
                    background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                    borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-border)',
                    boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                    color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                  }}>
                  {active && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: 'radial-gradient(circle at 50% 50%, rgba(91,108,247,0.08) 0%, transparent 70%)',
                      }}
                    />
                  )}
                  <span className="relative z-[1]">{t.icon}</span>
                  <span className="relative z-[1] text-xs font-medium">{t.label}</span>
                </button>
              );
            })}

            {/* Unlocked branded themes */}
            {unlockedThemes.map(t => {
              const active = activeThemeId === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => applyTheme(t.id)}
                  className="relative flex cursor-pointer items-center gap-[var(--nope-space-sm)] overflow-hidden rounded-[var(--nope-radius-lg)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                  style={{
                    background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                    borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-accent-15)',
                    boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                    color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                  }}>
                  {active && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: 'radial-gradient(circle at 50% 50%, rgba(91,108,247,0.08) 0%, transparent 70%)',
                      }}
                    />
                  )}
                  <span
                    className="relative z-[1] h-2.5 w-2.5 flex-shrink-0 rounded-full"
                    style={{ background: 'var(--nope-accent)' }}
                  />
                  <span className="relative z-[1] text-xs font-medium">{t.label}</span>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      handleRemoveTheme(t.id);
                    }}
                    aria-label={`Remove ${t.label} theme`}
                    className="relative z-[1] -mr-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-none bg-transparent transition-colors hover:bg-[rgba(255,255,255,0.1)]">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </button>
              );
            })}
          </div>

          {/* Branded theme code input */}
          <div className="border-border border-t pt-[var(--nope-space-lg)]">
            <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-[11px] leading-relaxed">
              Unlock a branded theme with an activation code.{' '}
              <a
                href="mailto:makemytheme@studionope.nl?subject=Custom%20theme%20request%20%E2%80%94%20Visual%20Issue%20Reporter"
                className="text-accent underline-offset-2 hover:underline">
                Request your own
              </a>
              .
            </span>
            <div className="flex gap-[var(--nope-space-sm)]">
              <input
                type="text"
                value={themeCode}
                onChange={e => {
                  setThemeCode(e.target.value);
                  if (themeCodeStatus !== 'idle') setThemeCodeStatus('idle');
                }}
                onKeyDown={e => e.key === 'Enter' && handleActivateThemeCode()}
                placeholder="Enter activation code"
                className="input flex-1"
                style={themeCodeStatus === 'error' ? { borderColor: 'var(--nope-input-border-error)' } : undefined}
              />
              <button
                onClick={handleActivateThemeCode}
                disabled={!themeCode.trim()}
                title="Activate"
                className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                style={{
                  height: 32,
                  width: 32,
                  padding: 0,
                  flexShrink: 0,
                  borderRadius: 'var(--nope-input-radius)',
                  background: themeCode.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                  border: themeCode.trim() ? 'none' : '1px solid var(--nope-input-border)',
                  color: themeCode.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                }}>
                <IconCheck />
              </button>
            </div>
            {themeCodeStatus === 'error' && (
              <span className="text-accent-red mt-[var(--nope-space-sm)] block text-[11px]">
                Invalid code — check for typos or contact your administrator.
              </span>
            )}
            {themeCodeStatus === 'already' && (
              <span
                className="mt-[var(--nope-space-sm)] block text-[11px]"
                style={{ color: 'var(--nope-accent-orange)' }}>
                This theme is already unlocked.
              </span>
            )}
            {themeCodeStatus === 'success' && (
              <span
                className="mt-[var(--nope-space-sm)] block text-[11px]"
                style={{ color: 'var(--nope-accent-green)' }}>
                Theme unlocked and activated.
              </span>
            )}
            {unlockedThemes.length > 0 && (
              <div className="mt-[var(--nope-space-sm)] space-y-[var(--nope-space-sm)]">
                {unlockedThemes.map(t => (
                  <div
                    key={t.id}
                    className="border-border flex items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-input-radius)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)]"
                    style={{ background: 'var(--nope-bg-secondary)' }}>
                    <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: 'var(--nope-accent)' }} />
                    <span className="text-text-primary flex-1 text-xs font-medium">{t.label}</span>
                    <button
                      onClick={() => handleRemoveTheme(t.id)}
                      className="text-text-tertiary hover:text-accent-red cursor-pointer border-none bg-transparent text-[10px] transition-colors">
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
});

ThemeCard.displayName = 'ThemeCard';

export { ThemeCard };
