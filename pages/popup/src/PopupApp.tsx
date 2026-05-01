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

type ActiveTool = 'select' | 'pencil' | 'inspect' | null;

export default function PopupApp() {
  const [micEnabled, setMicEnabled] = useState(false);
  // Mirrored from chrome.storage by the side panel's HomeView. When the
  // panel is doing something — capturing a screenshot in select / draw /
  // inspect, or recording — the popup reflects the same disabled / Stop
  // states so the two surfaces never disagree.
  const [activeTool, setActiveTool] = useState<ActiveTool>(null);
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);

  useEffect(() => {
    chrome.storage.local.get(['popupMicEnabled', 'panelActiveTool', 'panelRecording'], result => {
      setMicEnabled(!!result.popupMicEnabled);
      setActiveTool((result.panelActiveTool as ActiveTool) ?? null);
      const rec = result.panelRecording as { startedAt?: number } | undefined;
      setRecordingStartedAt(rec?.startedAt ?? null);
    });

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      if ('popupMicEnabled' in changes) setMicEnabled(!!changes.popupMicEnabled.newValue);
      if ('panelActiveTool' in changes) setActiveTool((changes.panelActiveTool.newValue as ActiveTool) ?? null);
      if ('panelRecording' in changes) {
        const rec = changes.panelRecording.newValue as { startedAt?: number } | undefined;
        setRecordingStartedAt(rec?.startedAt ?? null);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // Live elapsed-seconds counter while a recording is active.
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  useEffect(() => {
    if (recordingStartedAt === null) {
      setRecordingElapsed(0);
      return;
    }
    setRecordingElapsed(Math.max(0, Math.floor((Date.now() - recordingStartedAt) / 1000)));
    const id = setInterval(() => {
      setRecordingElapsed(Math.max(0, Math.floor((Date.now() - recordingStartedAt) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [recordingStartedAt]);

  const recording = recordingStartedAt !== null;
  // Anything the side panel is busy with disables the click-through tools.
  // Recording disables select/draw/inspect/record; an active tool disables
  // all four (matches the side panel's `disabled={recording || (activeTool !== null && activeTool !== '<self>')}` rule).
  const toolDisabled = (self: ActiveTool) => recording || (activeTool !== null && activeTool !== self);

  // The side panel is tab-scoped: the global default is `enabled: false`,
  // so we explicitly enable it on the target tab before calling open().
  // Without this `open({ tabId })` would fail silently because the panel
  // option resolves to `disabled` for that tab.
  const enableForTab = (tabId: number) =>
    chrome.sidePanel.setOptions({ tabId, enabled: true, path: 'side-panel/index.html' });

  // Tool clicks: stash a `pendingTool` flag in storage and open the side
  // panel. The side panel's HomeView reads the flag on mount AND on
  // subsequent writes (storage onChanged) and calls the matching handler
  // itself — same code path as clicking the tool inside the side panel.
  // Doing it via durable storage instead of a runtime message means we
  // don't race against the side panel's listener registration when it
  // boots from cold (which is why popup → ACTIVATE_TOOL worked for some
  // tools and silently dropped others).
  const activate = async (tool: 'select' | 'pencil' | 'inspect' | 'record') => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await enableForTab(tab.id);
      await chrome.storage.local.set({ pendingTool: { tool, ts: Date.now() } });
      await chrome.sidePanel.open({ tabId: tab.id });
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

  // Stop recording from popup — write a fresh timestamp the side panel
  // listens for, then close the popup. The side panel's actual
  // MediaRecorder/AudioContext lives in HomeView; only it can stop them.
  const stopRecordingFromPopup = async () => {
    await chrome.storage.local.set({ panelStopRecordingRequested: Date.now() });
    window.close();
  };

  const formatElapsed = (s: number) => {
    const mm = Math.floor(s / 60)
      .toString()
      .padStart(2, '0');
    const ss = (s % 60).toString().padStart(2, '0');
    return `${mm}:${ss}`;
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
            <ToolButton
              icon="select"
              label="Select"
              active={activeTool === 'select'}
              disabled={toolDisabled('select')}
              onClick={() => void activate('select')}
            />
            <ToolButton
              icon="pencil"
              label="Draw"
              active={activeTool === 'pencil'}
              disabled={toolDisabled('pencil')}
              onClick={() => void activate('pencil')}
            />
            <ToolButton
              icon="inspect"
              label="Inspect"
              active={activeTool === 'inspect'}
              disabled={toolDisabled('inspect')}
              onClick={() => void activate('inspect')}
            />
            {recording ? (
              <button
                onClick={() => void stopRecordingFromPopup()}
                className="home-stop-recording-btn"
                title="Stop recording">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="6" width="12" height="12" rx="1.5" />
                </svg>
                <span>Stop</span>
                <span className="home-recording-time">{formatElapsed(recordingElapsed)}</span>
              </button>
            ) : (
              <ToolButton
                icon="record"
                label="Record"
                active={false}
                disabled={activeTool !== null}
                onClick={() => void activate('record')}
              />
            )}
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
