import { useState, useEffect } from 'react';

// ─── Icons ────────────────────────────────────────────────────────────────────

const SelectIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M5.7 3.75V3.75C4.62304 3.75 3.75 4.62305 3.75 5.7V5.75M18.25 3.75V3.75C19.3546 3.75 20.25 4.64543 20.25 5.75V5.75M3.75 18.25V18.3C3.75 19.377 4.62304 20.25 5.7 20.25V20.25M18.25 20.25V20.25C19.3546 20.25 20.25 19.3546 20.25 18.25V18.25M10.25 3.75H13.75M20.25 10.25V13.75M13.75 20.25H10.25M3.75 13.75V10.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CanvasIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M12 2.75C6.89137 2.75 2.75 6.89137 2.75 12C2.75 17.1086 6.89137 21.25 12 21.25C17.1086 21.25 21.25 17.1086 21.25 12C21.25 4.29167 9.94444 5.31944 8.40278 9.94444"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const InspectIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M3.75 4.75C3.75 4.19772 4.19772 3.75 4.75 3.75H7.25C7.80228 3.75 8.25 4.19772 8.25 4.75V7.25C8.25 7.80228 7.80228 8.25 7.25 8.25H4.75C4.19772 8.25 3.75 7.80228 3.75 7.25V4.75Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M15.75 4.75C15.75 4.19772 16.1977 3.75 16.75 3.75H19.25C19.8023 3.75 20.25 4.19772 20.25 4.75V7.25C20.25 7.80228 19.8023 8.25 19.25 8.25H18H16.75C16.1977 8.25 15.75 7.80228 15.75 7.25V6V4.75Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M3.75 16.75C3.75 16.1977 4.19772 15.75 4.75 15.75H7C7.55228 15.75 8 16.1977 8 16.75V18V19.25C8 19.8023 7.55228 20.25 7 20.25H4.75C4.19772 20.25 3.75 19.8023 3.75 19.25V16.75Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path
      d="M19.7473 14.2136L12.9157 12.2617C12.5164 12.1476 12.1471 12.5169 12.2613 12.9162L14.2131 19.7478C14.3436 20.2045 14.9631 20.2716 15.1883 19.8533L16.7456 16.9612C16.7947 16.87 16.8695 16.7952 16.9607 16.7461L19.8528 15.1888C20.2711 14.9636 20.204 14.3441 19.7473 14.2136Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    <path d="M15.75 6H8.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 8.25V15.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18 8.25V10.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 18H10.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const RecordIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="4" fill="currentColor" />
  </svg>
);

const MicOffIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M16.25 11.5V7C16.25 4.65279 14.3472 2.75 12 2.75C10.6334 2.75 9.41741 3.39504 8.63994 4.39727M3 3L7.75 7.75M7.75 7.75V11.5C7.75 13.8472 9.65279 15.75 12 15.75C13.0463 15.75 14.0043 15.3719 14.7449 14.7449M7.75 7.75L14.7449 14.7449M14.7449 14.7449L17.0474 17.0474M21 21L17.0474 17.0474M12 19C8.92453 19 6.2814 17.1489 5.12407 14.5M12 19V21.25M12 19C13.9439 19 15.715 18.2605 17.0474 17.0474"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const MicOnIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M12.0009 19C15.0764 19 17.7195 17.1489 18.8769 14.5M12.0009 19C8.92546 19 6.28233 17.1489 5.125 14.5M12.0009 19V21.25M12.0009 15.75C9.65372 15.75 7.75093 13.8472 7.75093 11.5V7C7.75093 4.65279 9.65372 2.75 12.0009 2.75C14.3481 2.75 16.2509 4.65279 16.2509 7V11.5C16.2509 13.8472 14.3481 15.75 12.0009 15.75Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SettingsIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M12 14.5C13.3807 14.5 14.5 13.3807 14.5 12C14.5 10.6193 13.3807 9.5 12 9.5C10.6193 9.5 9.5 10.6193 9.5 12C9.5 13.3807 10.6193 14.5 12 14.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.9 12C19.9 12.39 19.87 12.77 19.82 13.14L21.94 14.81C22.13 14.96 22.18 15.24 22.06 15.46L20.06 18.96C19.94 19.18 19.67 19.26 19.45 19.18L16.97 18.18C16.43 18.59 15.85 18.93 15.21 19.18L14.85 21.81C14.82 22.06 14.6 22.25 14.35 22.25H10.35C10.1 22.25 9.88 22.06 9.85 21.81L9.49 19.18C8.85 18.93 8.27 18.59 7.73 18.18L5.25 19.18C5.03 19.26 4.76 19.18 4.64 18.96L2.64 15.46C2.52 15.24 2.57 14.96 2.76 14.81L4.88 13.14C4.83 12.77 4.8 12.39 4.8 12C4.8 11.61 4.83 11.23 4.88 10.86L2.76 9.19C2.57 9.04 2.51 8.76 2.63 8.54L4.63 5.04C4.75 4.82 5.02 4.74 5.24 4.82L7.72 5.82C8.26 5.41 8.84 5.07 9.48 4.82L9.84 2.19C9.87 1.94 10.09 1.75 10.34 1.75H14.34C14.59 1.75 14.81 1.94 14.84 2.19L15.2 4.82C15.84 5.07 16.42 5.41 16.96 5.82L19.44 4.82C19.66 4.74 19.93 4.82 20.05 5.04L22.05 8.54C22.17 8.76 22.12 9.04 21.93 9.19L19.81 10.86C19.87 11.23 19.9 11.61 19.9 12Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// ─── Tool button ───────────────────────────────────────────────────────────────

interface ToolBtnProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  variant?: 'default' | 'active';
}

const ToolBtn = ({ icon, label, onClick, variant = 'default' }: ToolBtnProps) => {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '14px 8px',
        borderRadius: 20,
        border: `1px solid ${variant === 'active' ? 'var(--nope-accent-50)' : hovered ? 'var(--nope-accent-25)' : 'var(--nope-accent-15)'}`,
        background:
          variant === 'active'
            ? 'var(--nope-accent-10)'
            : hovered
              ? 'var(--nope-bg-tertiary)'
              : 'var(--nope-bg-secondary)',
        color: hovered || variant === 'active' ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
        fontFamily: 'var(--nope-font-sans)',
        fontSize: 13,
        fontWeight: 500,
        cursor: 'pointer',
        transition:
          'border-color 150ms var(--nope-ease-out-cubic), background 150ms var(--nope-ease-out-cubic), color 150ms var(--nope-ease-out-cubic)',
        letterSpacing: '-0.01em',
      }}>
      {/* Icon always in accent color */}
      <span style={{ color: 'var(--nope-accent)', display: 'flex', alignItems: 'center' }}>{icon}</span>
      {label}
    </button>
  );
};

// ─── Mic button (full-width) ────────────────────────────────────────────────

interface MicBtnProps {
  enabled: boolean;
  onClick: () => void;
}

const MicBtn = ({ enabled, onClick }: MicBtnProps) => {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '14px 8px',
        borderRadius: 20,
        border: `1px solid ${enabled ? 'rgba(0,166,126,0.25)' : hovered ? 'var(--nope-border-hover)' : 'var(--nope-border)'}`,
        background: enabled
          ? 'var(--nope-accent-green-10)'
          : hovered
            ? 'var(--nope-bg-tertiary)'
            : 'var(--nope-bg-secondary)',
        color: enabled
          ? 'var(--nope-accent-green)'
          : hovered
            ? 'var(--nope-text-primary)'
            : 'var(--nope-text-secondary)',
        fontFamily: 'var(--nope-font-sans)',
        fontSize: 13,
        fontWeight: 500,
        cursor: 'pointer',
        width: '100%',
        transition:
          'border-color 150ms var(--nope-ease-out-cubic), background 150ms var(--nope-ease-out-cubic), color 150ms var(--nope-ease-out-cubic)',
        letterSpacing: '-0.01em',
      }}>
      {enabled ? <MicOnIcon /> : <MicOffIcon />}
      {enabled ? 'Microphone on' : 'Microphone off'}
    </button>
  );
};

// ─── Main app ─────────────────────────────────────────────────────────────────

export default function PopupApp() {
  const [micEnabled, setMicEnabled] = useState(false);

  useEffect(() => {
    chrome.storage.local.get('popupMicEnabled', result => {
      setMicEnabled(!!result.popupMicEnabled);
    });
  }, []);

  const openSidePanelAndActivate = async (tool: 'select' | 'pencil' | 'inspect') => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.sidePanel.open({ tabId: tab.id });
      chrome.runtime.sendMessage({ type: 'ACTIVATE_TOOL', payload: { tool } });
    }
    window.close();
  };

  const openSidePanelForRecord = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
    window.close();
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    chrome.storage.local.set({ popupMicEnabled: next });
  };

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
    window.close();
  };

  return (
    <div
      style={{
        background: 'var(--nope-bg)',
        display: 'flex',
        flexDirection: 'column',
      }}>
      {/* Header — title + subtitle left, settings icon right */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          padding: '20px 20px 16px',
        }}>
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 20,
              fontWeight: 600,
              fontFamily: 'var(--nope-font-sans)',
              color: 'var(--nope-text-primary)',
              letterSpacing: '-0.03em',
              lineHeight: 1.25,
            }}>
            Report
          </h1>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: 12,
              fontFamily: 'var(--nope-font-sans)',
              color: 'var(--nope-text-tertiary)',
              letterSpacing: '-0.01em',
              lineHeight: 1.4,
            }}>
            Capture and report visual issues
          </p>
        </div>

        {/* Settings icon button */}
        <button
          onClick={openSettings}
          title="Open Settings"
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 32,
            height: 32,
            borderRadius: 10,
            border: '1px solid var(--nope-border)',
            background: 'var(--nope-bg-secondary)',
            cursor: 'pointer',
            color: 'var(--nope-text-tertiary)',
            transition:
              'border-color 150ms var(--nope-ease-out-cubic), color 150ms var(--nope-ease-out-cubic), background 150ms var(--nope-ease-out-cubic)',
          }}
          onMouseEnter={e => {
            const btn = e.currentTarget as HTMLButtonElement;
            btn.style.borderColor = 'var(--nope-border-hover)';
            btn.style.color = 'var(--nope-text-secondary)';
            btn.style.background = 'var(--nope-bg-tertiary)';
          }}
          onMouseLeave={e => {
            const btn = e.currentTarget as HTMLButtonElement;
            btn.style.borderColor = 'var(--nope-border)';
            btn.style.color = 'var(--nope-text-tertiary)';
            btn.style.background = 'var(--nope-bg-secondary)';
          }}>
          <SettingsIcon />
        </button>
      </div>

      {/* Full-width divider */}
      <div style={{ borderTop: '1px solid var(--nope-border)' }} />

      {/* Tool grid — dot grid background + 2×2 buttons */}
      <div style={{ position: 'relative', padding: '16px 20px', overflow: 'hidden' }}>
        {/* Scoped dot grid */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.5,
            backgroundImage: `radial-gradient(circle, var(--nope-grid-dot-color) var(--nope-grid-dot-size), transparent var(--nope-grid-dot-size))`,
            backgroundSize: 'var(--nope-grid-gap) var(--nope-grid-gap)',
            pointerEvents: 'none',
          }}
        />
        {/* Subtle accent glow from bottom */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(ellipse at 50% 120%, var(--nope-accent-5) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
        {/* Buttons — above the background layers */}
        <div
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
          }}>
          <ToolBtn icon={<SelectIcon />} label="Select" onClick={() => openSidePanelAndActivate('select')} />
          <ToolBtn icon={<CanvasIcon />} label="Canvas" onClick={() => openSidePanelAndActivate('pencil')} />
          <ToolBtn icon={<InspectIcon />} label="Inspect" onClick={() => openSidePanelAndActivate('inspect')} />
          <ToolBtn icon={<RecordIcon />} label="Record" onClick={openSidePanelForRecord} />
        </div>
      </div>

      {/* Full-width divider */}
      <div style={{ borderTop: '1px solid var(--nope-border)' }} />

      {/* Mic — full-width */}
      <div style={{ padding: '16px 20px' }}>
        <MicBtn enabled={micEnabled} onClick={toggleMic} />
      </div>
    </div>
  );
}
