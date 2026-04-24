import ActivationForm from './ActivationForm';
import { useState } from 'react';

const WelcomeApp = () => {
  const [mode, setMode] = useState<'landing' | 'activate'>('landing');

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 48,
        fontFamily: '-apple-system, system-ui, sans-serif',
        background: '#0a0a0a',
        color: '#fafafa',
      }}>
      <div style={{ maxWidth: 560, width: '100%', textAlign: 'center' }}>
        <h1 style={{ fontSize: 48, margin: '0 0 16px', fontWeight: 600, lineHeight: 1.1 }}>Welcome to Glitches</h1>
        <p style={{ fontSize: 18, margin: '0 0 48px', color: '#a3a3a3', lineHeight: 1.5 }}>
          Ship better bug reports. Capture annotated screenshots, record screen videos, and open GitHub issues without
          leaving the tab.
        </p>

        {mode === 'landing' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
            <a
              href="https://glitches.studionope.nl/pricing"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-block',
                background: '#fafafa',
                color: '#0a0a0a',
                padding: '16px 32px',
                borderRadius: 12,
                textDecoration: 'none',
                fontSize: 16,
                fontWeight: 600,
                minWidth: 240,
              }}>
              See plans →
            </a>
            <button
              onClick={() => setMode('activate')}
              style={{
                background: 'transparent',
                color: '#fafafa',
                padding: '16px 32px',
                borderRadius: 12,
                border: '1px solid #404040',
                fontSize: 16,
                fontWeight: 500,
                cursor: 'pointer',
                minWidth: 240,
              }}>
              I have a license key
            </button>
          </div>
        ) : (
          <ActivationForm onBack={() => setMode('landing')} />
        )}
      </div>
    </main>
  );
};

export default WelcomeApp;
