import PricingApp from './PricingApp';
import { createRoot } from 'react-dom/client';
import './index.css';

type ThemeFamily = 'classic' | 'ask-phill' | 'mission-control' | 'field-manual' | 'observatory' | 'strix';
type ThemeMode = 'auto' | 'light' | 'dark';

const isSystemLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;
const migrateLegacy = (legacy?: string): ThemeFamily =>
  legacy === 'ask-phill' || legacy === 'strix' ? (legacy as ThemeFamily) : 'classic';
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
    createRoot(root).render(<PricingApp />);
  }
});
