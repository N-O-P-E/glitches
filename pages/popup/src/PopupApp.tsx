import { Icon, ToolButton } from '@extension/ui';
import { useEffect, useState } from 'react';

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

const OpenSidePanelIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect
      x="3.75"
      y="4.75"
      width="16.5"
      height="14.5"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M14.5 4.75V19.25" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export default function PopupApp() {
  const [micEnabled, setMicEnabled] = useState(false);

  useEffect(() => {
    chrome.storage.local.get('popupMicEnabled', result => {
      setMicEnabled(!!result.popupMicEnabled);
    });
  }, []);

  // The side panel is tab-scoped: the global default is `enabled: false`,
  // so we explicitly enable it on the target tab before calling open().
  // Without this `open({ tabId })` would fail silently because the panel
  // option resolves to `disabled` for that tab.
  const enableForTab = (tabId: number) =>
    chrome.sidePanel.setOptions({ tabId, enabled: true, path: 'side-panel/index.html' });

  // Tool clicks open the side panel for the active tab, kick off the requested
  // tool there, and close the popup so the user lands in the side-panel flow.
  const activate = async (tool: 'select' | 'pencil' | 'inspect') => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await enableForTab(tab.id);
      await chrome.sidePanel.open({ tabId: tab.id });
      chrome.runtime.sendMessage({ type: 'ACTIVATE_TOOL', payload: { tool } });
    }
    window.close();
  };

  const openSidePanel = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await enableForTab(tab.id);
      await chrome.sidePanel.open({ tabId: tab.id });
    }
    window.close();
  };

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
    window.close();
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    chrome.storage.local.set({ popupMicEnabled: next });
  };

  return (
    <div className="popup-shell" style={{ background: 'var(--nope-bg)' }}>
      <div aria-hidden className="popup-dots" />
      <div aria-hidden className="popup-top-fade" />
      <div
        className="popup-content"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--nope-space-lg)',
          padding: 'var(--nope-space-lg)',
        }}>
        <header className="home-header">
          <div>
            <h1 className="home-title">Visual Issues</h1>
            <p className="home-subtitle">Capture and report visual bugs</p>
          </div>
          <div className="home-header-actions">
            <button
              className="home-settings-btn icon-btn"
              onClick={() => void openSidePanel()}
              title="Open side panel"
              style={{ color: 'var(--nope-accent)' }}>
              <OpenSidePanelIcon />
            </button>
            <button
              className="home-settings-btn icon-btn"
              onClick={openSettings}
              title="Settings"
              style={{ color: 'var(--nope-accent)' }}>
              <Icon name="settings" size="sm" />
            </button>
          </div>
        </header>

        {/* No card wrapper here — the popup wants the tools to read as a
            flat surface directly on the page background. The side panel
            keeps its `.sidepanel-card` chrome for the same content. */}
        <div aria-label="Actions">
          <div className="home-tools-grid">
            <ToolButton icon="select" label="Select" active={false} onClick={() => void activate('select')} />
            <ToolButton icon="pencil" label="Canvas" active={false} onClick={() => void activate('pencil')} />
            <ToolButton icon="inspect" label="Inspect" active={false} onClick={() => void activate('inspect')} />
            <ToolButton icon="record" label="Record" active={false} onClick={() => void openSidePanel()} />
          </div>
          <button
            className={`home-mic-toggle${micEnabled ? 'home-mic-toggle--enabled' : ''}`}
            onClick={toggleMic}
            title={micEnabled ? 'Microphone on' : 'Microphone off'}>
            {micEnabled ? <MicOnIcon /> : <MicOffIcon />}
            {micEnabled ? 'Microphone on' : 'Microphone off'}
          </button>
        </div>
      </div>
    </div>
  );
}
