import OptionsApp from './OptionsApp';
import { createRoot } from 'react-dom/client';
import './index.css';

// Apply saved theme BEFORE mounting React to avoid flash.
// Inline scripts are blocked by extension CSP, so we use chrome.storage here.
chrome.storage.local.get(['theme', 'extensionTheme'], result => {
  const brand = result.extensionTheme as string | undefined;
  const base = result.theme as string | undefined;
  const shouldUseLight =
    base === 'light' || (base === 'auto' && window.matchMedia('(prefers-color-scheme: light)').matches);
  if (brand && brand !== 'default') {
    document.documentElement.setAttribute('data-theme', brand);
  } else if (shouldUseLight) {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }

  const root = document.getElementById('app-container');
  if (root) {
    createRoot(root).render(<OptionsApp />);
  }
});
