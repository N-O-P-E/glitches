import PricingApp from './PricingApp';
import { createRoot } from 'react-dom/client';
import './index.css';

// Apply saved theme before React mounts to avoid flash.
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
    createRoot(root).render(<PricingApp />);
  }
});
