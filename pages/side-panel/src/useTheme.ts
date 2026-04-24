import { GATED_THEME_FAMILIES, isGatedFamily, isSuperAdminEmail, useIsSuperAdmin } from '@extension/shared';
import { useCallback, useEffect, useState } from 'react';

type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';
type BaseTheme = ThemeMode; // alias for backwards compatibility with existing imports

interface ThemeFamilyInfo {
  value: ThemeFamily;
  label: string;
  blurb: string;
  /** Preview `data-theme` value used when rendering a theme swatch */
  preview: string;
  /** Accent color for the family — used for icon tinting + quick previews */
  accent: string;
}

// Labels deliberately avoid the client brand names ("Ask Phill", "Strix");
// those themes are still stored as `ask-phill` / `strix` for back-compat
// with existing chrome.storage values, but shown to super admins as the
// neutral names below.
const THEME_FAMILIES: ThemeFamilyInfo[] = [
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
    label: 'Mission Control',
    blurb: 'Console, phosphor cyan',
    preview: 'mission-control-dark',
    accent: '#5cead4',
  },
  {
    value: 'field-manual',
    label: 'Field Manual',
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

const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

/** Storage keys. `themeFamily` replaces the legacy `extensionTheme`. */
const FAMILY_KEY = 'themeFamily';
const MODE_KEY = 'theme'; // kept to honour existing storage layout

const prefersLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;

const resolveMode = (mode: ThemeMode): 'dark' | 'light' => {
  if (mode === 'auto') return prefersLight() ? 'light' : 'dark';
  return mode;
};

/** Build the `data-theme` attribute value for a family+mode combo. */
const resolveDataTheme = (family: ThemeFamily, mode: ThemeMode): string => {
  const resolved = resolveMode(mode);
  return family === 'classic' ? resolved : `${family}-${resolved}`;
};

/** Apply a family+mode combo to the document root. */
const applyTheme = (family: ThemeFamily, mode: ThemeMode) => {
  const value = resolveDataTheme(family, mode);
  document.documentElement.setAttribute('data-theme', value);
};

/** Migrate legacy `extensionTheme` (ask-phill / strix / default) into the new `themeFamily` key.
 *  Returns the resolved family, and writes it to storage if a migration occurred. */
const migrateLegacyTheme = (legacy?: string): ThemeFamily => {
  if (!legacy || legacy === 'default') return 'classic';
  if (legacy === 'ask-phill' || legacy === 'strix') return legacy;
  // Any other legacy value falls back to classic
  return 'classic';
};

/** Apply saved theme on load (call once at app startup, before React renders).
 *  If a non-super-admin ends up on a gated family (e.g. because they were
 *  previously signed in as a team member or the value is stale), fall back
 *  to `classic` and rewrite storage so the UI stays consistent. */
const initTheme = () => {
  chrome.storage.local.get([FAMILY_KEY, MODE_KEY, 'extensionTheme', 'auth.email'], result => {
    const stored = (result[FAMILY_KEY] as ThemeFamily | undefined) ?? migrateLegacyTheme(result.extensionTheme);
    const mode = (result[MODE_KEY] as ThemeMode | undefined) ?? 'auto';
    const email = result['auth.email'] as string | undefined;
    const family: ThemeFamily = isGatedFamily(stored) && !isSuperAdminEmail(email) ? 'classic' : stored;
    if (family !== stored) {
      chrome.storage.local.set({ [FAMILY_KEY]: family });
    }
    applyTheme(family, mode);
  });
};

const useTheme = () => {
  const [family, setFamilyState] = useState<ThemeFamily>('classic');
  const [mode, setModeState] = useState<ThemeMode>('auto');
  const isSuperAdmin = useIsSuperAdmin();

  // Load persisted values
  useEffect(() => {
    chrome.storage.local.get([FAMILY_KEY, MODE_KEY, 'extensionTheme', 'auth.email'], result => {
      const legacy = result.extensionTheme as string | undefined;
      const storedFamily = result[FAMILY_KEY] as ThemeFamily | undefined;
      const storedMode = (result[MODE_KEY] as ThemeMode | undefined) ?? 'auto';
      const email = result['auth.email'] as string | undefined;
      const migrated = storedFamily ?? migrateLegacyTheme(legacy);
      // Non-super-admins get bumped to classic if they somehow landed on a
      // gated family (e.g. account switch, stale storage).
      const resolvedFamily: ThemeFamily = isGatedFamily(migrated) && !isSuperAdminEmail(email) ? 'classic' : migrated;
      setFamilyState(resolvedFamily);
      setModeState(storedMode);
      applyTheme(resolvedFamily, storedMode);
      // One-shot migration: persist the new key, clear the legacy one
      if (!storedFamily && legacy) {
        chrome.storage.local.set({ [FAMILY_KEY]: resolvedFamily });
        chrome.storage.local.remove('extensionTheme');
      } else if (resolvedFamily !== migrated) {
        chrome.storage.local.set({ [FAMILY_KEY]: resolvedFamily });
      }
    });
  }, []);

  // Track system preference when mode === 'auto'
  useEffect(() => {
    if (mode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = () => applyTheme(family, 'auto');
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [family, mode]);

  // Keep in sync with storage changes coming from other surfaces (options page, etc.)
  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      let nextFamily = family;
      let nextMode = mode;
      if (FAMILY_KEY in changes) nextFamily = (changes[FAMILY_KEY].newValue as ThemeFamily) ?? 'classic';
      if (MODE_KEY in changes) nextMode = (changes[MODE_KEY].newValue as ThemeMode) ?? 'auto';
      if (nextFamily !== family) setFamilyState(nextFamily);
      if (nextMode !== mode) setModeState(nextMode);
      if (FAMILY_KEY in changes || MODE_KEY in changes) applyTheme(nextFamily, nextMode);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [family, mode]);

  const setFamily = useCallback(
    (next: ThemeFamily) => {
      setFamilyState(next);
      applyTheme(next, mode);
      chrome.storage.local.set({ [FAMILY_KEY]: next });
      // Notify background for icon + overlay sync
      chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family: next, mode } }).catch(() => {});
    },
    [mode],
  );

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeState(next);
      applyTheme(family, next);
      chrome.storage.local.set({ [MODE_KEY]: next });
      chrome.runtime.sendMessage({ type: 'UPDATE_ICON_THEME', payload: { family, mode: next } }).catch(() => {});
    },
    [family],
  );

  // Paintbrush cycle skips gated families for non-super-admins so they never
  // surface the client-brand themes (Ink / Voltage) even by accident.
  const visibleFamilies = isSuperAdmin
    ? THEME_FAMILIES
    : THEME_FAMILIES.filter(t => !GATED_THEME_FAMILIES.has(t.value));

  const cycleFamily = useCallback(() => {
    const list = visibleFamilies;
    const i = list.findIndex(t => t.value === family);
    const next = list[(i + 1) % list.length].value;
    setFamily(next);
  }, [family, setFamily, visibleFamilies]);

  const cycleMode = useCallback(() => {
    const order: ThemeMode[] = ['auto', 'dark', 'light'];
    const i = order.indexOf(mode);
    setMode(order[(i + 1) % order.length]);
  }, [mode, setMode]);

  return {
    family,
    mode,
    setFamily,
    setMode,
    cycleFamily,
    cycleMode,
    families: visibleFamilies,
    modes: THEME_MODES,
    isSuperAdmin,
    /** Fully resolved `data-theme` value */
    dataTheme: resolveDataTheme(family, mode),
  };
};

export type { ThemeFamily, ThemeMode, BaseTheme, ThemeFamilyInfo };
export { THEME_FAMILIES, THEME_MODES, resolveDataTheme, applyTheme, initTheme, useTheme };
