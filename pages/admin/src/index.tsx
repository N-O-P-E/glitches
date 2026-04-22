import AdminApp from './AdminApp';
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

// Apply saved theme before React mounts to avoid flash.
chrome.storage.local.get(['themeFamily', 'theme', 'extensionTheme'], result => {
  const family = (result.themeFamily as ThemeFamily | undefined) ?? migrateLegacy(result.extensionTheme as string);
  const mode = (result.theme as ThemeMode | undefined) ?? 'auto';
  document.documentElement.setAttribute('data-theme', resolveDataTheme(family, mode));

  const root = document.getElementById('app-container');
  if (root) {
    createRoot(root).render(<AdminApp />);
  }
});

// Live-sync: any surface (side panel paintbrush, options theme card, admin footer
// paintbrush) writes `themeFamily`/`theme` to storage — reflect the change on
// this page so the paintbrush cycles colours here too.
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
// Track system preference when mode === 'auto' so cycling stays correct across schemes.
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (cachedMode === 'auto') {
    document.documentElement.setAttribute('data-theme', resolveDataTheme(cachedFamily, 'auto'));
  }
});
