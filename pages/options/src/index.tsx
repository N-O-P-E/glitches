import OptionsApp from './OptionsApp';
import { createRoot } from 'react-dom/client';
import './index.css';

type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';

const isSystemLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;

const migrateLegacy = (legacy?: string): ThemeFamily => {
  if (legacy === 'ask-phill' || legacy === 'strix') return legacy;
  return 'classic';
};

const resolveDataTheme = (family: ThemeFamily, mode: ThemeMode): string => {
  const resolved = mode === 'auto' ? (isSystemLight() ? 'light' : 'dark') : mode;
  return family === 'classic' ? resolved : `${family}-${resolved}`;
};

// Apply saved theme BEFORE mounting React to avoid flash.
// Inline scripts are blocked by extension CSP, so we use chrome.storage here.
chrome.storage.local.get(['themeFamily', 'theme', 'extensionTheme'], result => {
  const family = (result.themeFamily as ThemeFamily | undefined) ?? migrateLegacy(result.extensionTheme as string);
  const mode = (result.theme as ThemeMode | undefined) ?? 'auto';
  document.documentElement.setAttribute('data-theme', resolveDataTheme(family, mode));

  const root = document.getElementById('app-container');
  if (root) {
    createRoot(root).render(<OptionsApp />);
  }
});

// Live-sync: the footer paintbrush (and side panel) write themeFamily/theme —
// update the root attribute so the page re-theming is immediate everywhere.
let cachedFamily: ThemeFamily = 'classic';
let cachedMode: ThemeMode = 'auto';
chrome.storage.local.get(['themeFamily', 'theme', 'extensionTheme'], result => {
  cachedFamily = (result.themeFamily as ThemeFamily | undefined) ?? migrateLegacy(result.extensionTheme as string);
  cachedMode = (result.theme as ThemeMode | undefined) ?? 'auto';
});
chrome.storage.onChanged.addListener(changes => {
  if ('themeFamily' in changes) cachedFamily = (changes.themeFamily.newValue as ThemeFamily) ?? 'classic';
  if ('theme' in changes) cachedMode = (changes.theme.newValue as ThemeMode) ?? 'auto';
  if ('themeFamily' in changes || 'theme' in changes) {
    document.documentElement.setAttribute('data-theme', resolveDataTheme(cachedFamily, cachedMode));
  }
});
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (cachedMode === 'auto') {
    document.documentElement.setAttribute('data-theme', resolveDataTheme(cachedFamily, 'auto'));
  }
});
