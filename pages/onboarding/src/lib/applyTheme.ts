// Applies the stored theme family + mode to <html data-theme>. Subscribes to
// chrome.storage changes so clicking a theme card in NameThemeStep — or the
// footer paintbrush cycle — live-updates the whole page without a reload.

import { isGatedFamily, isSuperAdminEmail } from '@extension/shared';

type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';

const isSystemLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;

const resolveDataTheme = (family: ThemeFamily, mode: ThemeMode): string => {
  const resolved = mode === 'auto' ? (isSystemLight() ? 'light' : 'dark') : mode;
  return family === 'classic' ? resolved : `${family}-${resolved}`;
};

const applyToDocument = (family: ThemeFamily, mode: ThemeMode) => {
  document.documentElement.setAttribute('data-theme', resolveDataTheme(family, mode));
};

// Exported so NameThemeStep can apply theme changes synchronously when the
// user clicks a card, without waiting for the chrome.storage roundtrip.
export const applyTheme = (family: ThemeFamily, mode: ThemeMode) => {
  applyToDocument(family, mode);
};

export const initTheme = (): (() => void) => {
  let family: ThemeFamily = 'classic';
  let mode: ThemeMode = 'auto';
  let superAdmin = false;

  const normalise = (candidate: ThemeFamily): ThemeFamily =>
    isGatedFamily(candidate) && !superAdmin ? 'classic' : candidate;

  chrome.storage.local.get(['themeFamily', 'theme', 'auth.email'], result => {
    superAdmin = isSuperAdminEmail(result['auth.email'] as string | undefined);
    const stored = (result.themeFamily as ThemeFamily | undefined) ?? 'classic';
    family = normalise(stored);
    mode = (result.theme as ThemeMode | undefined) ?? 'auto';
    if (family !== stored) {
      chrome.storage.local.set({ themeFamily: family });
    }
    applyToDocument(family, mode);
  });

  const storageListener = (changes: Record<string, chrome.storage.StorageChange>) => {
    if ('auth.email' in changes) {
      superAdmin = isSuperAdminEmail(changes['auth.email'].newValue as string | undefined);
      const corrected = normalise(family);
      if (corrected !== family) {
        family = corrected;
        chrome.storage.local.set({ themeFamily: family });
        applyToDocument(family, mode);
      }
    }
    if ('themeFamily' in changes) {
      const next = (changes.themeFamily.newValue as ThemeFamily) ?? 'classic';
      const corrected = normalise(next);
      family = corrected;
      if (corrected !== next) {
        chrome.storage.local.set({ themeFamily: corrected });
      }
      applyToDocument(family, mode);
    }
    if ('theme' in changes) {
      mode = (changes.theme.newValue as ThemeMode) ?? 'auto';
      applyToDocument(family, mode);
    }
  };
  chrome.storage.onChanged.addListener(storageListener);

  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const mqListener = () => {
    if (mode === 'auto') applyToDocument(family, mode);
  };
  mq.addEventListener('change', mqListener);

  return () => {
    chrome.storage.onChanged.removeListener(storageListener);
    mq.removeEventListener('change', mqListener);
  };
};

export type { ThemeFamily, ThemeMode };
