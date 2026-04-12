import PopupApp from './PopupApp';
import { createRoot } from 'react-dom/client';
import './index.css';

chrome.storage.local.get(['extensionTheme', 'theme'], result => {
  const brand = result.extensionTheme as string | undefined;
  const base = result.theme as string | undefined;
  if (brand && brand !== 'default') {
    document.documentElement.setAttribute('data-theme', brand);
  } else if (base === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  }

  const root = document.getElementById('app-container');
  if (root) {
    createRoot(root).render(<PopupApp />);
  }
});
