import { useEntitlement } from './auth/useEntitlement';
import { useGoogleSignIn } from './auth/useGoogleSignIn';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './useTheme';
import CreateIssueView from './views/CreateIssueView';
import HomeView from './views/HomeView';
import { PaywallView } from './views/PaywallView';
import { RedeemKeyView } from './views/RedeemKeyView';
import { SignInView } from './views/SignInView';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { VideoUploadStatus } from './views/HomeView';
import type { BrowserMetadata, CaptureCompleteMessage, RecordingCompleteMessage } from '@extension/shared';
import type { ReactNode } from 'react';

type View = 'home' | 'create-issue';
type RecordingData = RecordingCompleteMessage['payload'] & { videoDataUrl?: string };

const Gate = ({ children }: { children: ReactNode }) => {
  const { state: auth, signIn } = useGoogleSignIn();
  const accessToken = auth.status === 'signed-in' ? auth.accessToken : null;
  const { state: ent, refresh } = useEntitlement(accessToken);
  const [redeeming, setRedeeming] = useState(false);

  if (auth.status === 'idle' || auth.status === 'signing-in' || auth.status === 'error') {
    return (
      <SignInView
        onSignIn={() => signIn(true)}
        signingIn={auth.status === 'signing-in'}
        error={auth.status === 'error' ? auth.message : undefined}
      />
    );
  }
  if (ent.status === 'loading') return <div style={{ padding: 24 }}>Loading…</div>;
  if (ent.status === 'error' && ent.code === 'device_limit_exceeded') {
    return <div style={{ padding: 24 }}>Device limit reached. Open Settings to manage devices.</div>;
  }
  if (ent.status === 'error') return <div style={{ padding: 24 }}>Error: {ent.message}</div>;
  if (ent.claims.status === 'active' || ent.claims.status === 'trialing') return <>{children}</>;
  if (redeeming && accessToken) {
    return (
      <RedeemKeyView
        accessToken={accessToken}
        onSuccess={() => {
          setRedeeming(false);
          void refresh();
        }}
        onCancel={() => setRedeeming(false)}
      />
    );
  }
  return <PaywallView email={ent.claims.email} onRedeemKey={() => setRedeeming(true)} />;
};

export default function SidePanel() {
  const suppressOverlayResetRef = useRef(false);
  const [view, setView] = useState<View>('home');
  const [captureData, setCaptureData] = useState<CaptureCompleteMessage['payload'] | null>(null);
  const [browserMetadata, setBrowserMetadata] = useState<BrowserMetadata | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { theme, availableThemes } = useTheme();
  const online = useOnlineStatus();
  const [recordingData, setRecordingData] = useState<RecordingData | null>(null);
  const [videoUploadStatus, setVideoUploadStatus] = useState<VideoUploadStatus | null>(null);
  const isRecordingRef = useRef(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [jiraConnected, setJiraConnected] = useState(false);

  const openSettings = (section?: string) => {
    const url = new URL(chrome.runtime.getURL('options/index.html'));
    if (section) url.searchParams.set('section', section);
    chrome.tabs.create({ url: url.toString() });
  };

  const recheckConnections = useCallback(() => {
    chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (res: { connected: boolean } | undefined) => {
      if (res) setGithubConnected(res.connected);
    });
    chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (res: { connected: boolean } | undefined) => {
      if (res) setJiraConnected(res.connected);
    });
  }, []);

  // Re-check on view change or manual refresh trigger
  useEffect(() => {
    recheckConnections();
  }, [view, refreshKey, recheckConnections]);

  // Re-check whenever githubPat or jiraToken changes in storage (e.g. options page saved)
  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('githubPat' in changes || 'jiraToken' in changes) {
        recheckConnections();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [recheckConnections]);

  // Listen for messages from content-UI
  useEffect(() => {
    const listener = (message: { type: string; payload?: CaptureCompleteMessage['payload'] }) => {
      if (message.type === 'CAPTURE_COMPLETE' && message.payload) {
        setCaptureData(message.payload);
        // Don't switch view — create-issue view is already showing
      }
      // When overlay opens (tool activated), show the create-issue form — but not during recording
      if (message.type === 'OVERLAY_OPENED' && !isRecordingRef.current) {
        setBrowserMetadata(null);
        setView('create-issue');
      }
      // Browser metadata from content-UI
      if (message.type === 'BROWSER_METADATA' && message.payload) {
        setBrowserMetadata(message.payload as unknown as BrowserMetadata);
      }
      // When overlay is closed (dismissed without submitting), go back to home
      // But ignore if we dismissed it ourselves after a successful submit
      if (message.type === 'TOOL_SWITCHED' && (message as { payload?: { tool: string } }).payload?.tool === '') {
        if (suppressOverlayResetRef.current) {
          suppressOverlayResetRef.current = false;
          return;
        }
        setView('home');
        setCaptureData(null);
        setRecordingData(null);
        setVideoUploadStatus(null);
      }
      // Token revoked — refresh connector status
      if (message.type === 'TOKEN_REVOKED') {
        setRefreshKey(k => k + 1);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // Reset to home when switching tabs or navigating (overlay won't survive)
  useEffect(() => {
    const onActivated = () => {
      if (view === 'create-issue') {
        setView('home');
        setCaptureData(null);
        setBrowserMetadata(null);
        setRecordingData(null);
        setVideoUploadStatus(null);
      }
    };
    const onUpdated = (_tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (changeInfo.url && view === 'create-issue') {
        setView('home');
        setCaptureData(null);
        setBrowserMetadata(null);
        setRecordingData(null);
        setVideoUploadStatus(null);
      }
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [view]);

  const handleRecordingComplete = useCallback((data: RecordingCompleteMessage['payload']) => {
    setRecordingData(data);
    setVideoUploadStatus(null);
    setView('create-issue');
  }, []);

  const handleVideoUploadUpdate = useCallback((status: VideoUploadStatus) => {
    setVideoUploadStatus(status);
    // When upload succeeds, update recordingData with the videoUrl and/or videoDataUrl
    if (status.status === 'success') {
      setRecordingData(prev =>
        prev ? { ...prev, videoUrl: status.videoUrl, videoDataUrl: status.videoDataUrl } : prev,
      );
    }
  }, []);

  return (
    <Gate>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', paddingBottom: 48 }}>
        {!online && (
          <div
            style={{
              padding: '8px 16px',
              background: 'var(--status-warning)',
              color: '#000',
              fontSize: 13,
              fontWeight: 500,
              textAlign: 'center',
            }}>
            You are offline. Connect to report issues.
          </div>
        )}
        <div style={{ flex: 1 }}>
          {view === 'home' && !githubConnected && !jiraConnected ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '48px 24px',
                textAlign: 'center',
                minHeight: '60vh',
              }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: 'var(--nope-bg-tertiary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 16,
                }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M9.75 15.25L12 12.75M12 12.75L14.25 15.25M12 12.75V19.25M19.25 16.25C20.341 15.489 21 14.267 21 12.916C21 10.803 19.337 9.083 17.245 8.999C16.696 6.552 14.562 4.75 12 4.75C9.112 4.75 6.75 7.112 6.75 10C6.75 10.13 6.755 10.259 6.765 10.387C5.092 10.93 3.75 12.362 3.75 14.25C3.75 16.32 5.43 18 7.5 18"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Connect a platform</h2>
              <p style={{ fontSize: 13, color: 'var(--nope-text-secondary)', maxWidth: 260, marginBottom: 16 }}>
                You need at least one issue tracker connected to start reporting.
              </p>
              <button
                onClick={() => openSettings()}
                style={{
                  height: 36,
                  padding: '0 24px',
                  background: 'var(--nope-text-primary)',
                  color: 'var(--nope-bg)',
                  border: 'none',
                  borderRadius: 'var(--nope-radius-md)',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}>
                Open Settings
              </button>
            </div>
          ) : view === 'home' ? (
            <HomeView
              key={refreshKey}
              onOpenSettings={(section?: string) => openSettings(section)}
              themeLabel={theme === 'default' ? 'Default' : (availableThemes.find(t => t.id === theme)?.label ?? theme)}
              onMount={() => {
                // Dismiss any stale overlay when returning to home
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
              onRecordingComplete={handleRecordingComplete}
              onRecordingStateChange={(active: boolean) => {
                isRecordingRef.current = active;
              }}
              onVideoUploadUpdate={handleVideoUploadUpdate}
            />
          ) : null}
          {view === 'create-issue' && (
            <CreateIssueView
              captureData={captureData}
              browserMetadata={browserMetadata}
              recordingData={recordingData}
              videoUploadStatus={videoUploadStatus}
              onOpenWizard={() => openSettings()}
              githubConnected={githubConnected}
              jiraConnected={jiraConnected}
              onBack={() => {
                setView('home');
                setCaptureData(null);
                setRecordingData(null);
                setVideoUploadStatus(null);
                // Dismiss the overlay on the page
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
              onDismissOverlay={() => {
                // Dismiss overlay but suppress the TOOL_SWITCHED reset so success screen stays
                suppressOverlayResetRef.current = true;
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
              onSuccess={() => {
                setView('home');
                setCaptureData(null);
                setRecordingData(null);
                setVideoUploadStatus(null);
                // Dismiss the overlay on the page
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
            />
          )}
        </div>
        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '12px 20px',
            textAlign: 'center',
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: 0,
            fontFamily: "'Instrument Serif', serif",
            color: 'var(--brand-footer-text)',
            background: 'var(--brand-footer-bg)',
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 50,
          }}>
          {theme === 'default' ? (
            <a
              href="https://studionope.nl"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'inherit', textDecoration: 'none' }}>
              Built by <strong>Studio N.O.P.E.</strong>
            </a>
          ) : (
            <>
              <a
                href="https://studionope.nl"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'inherit', textDecoration: 'none' }}>
                Studio N.O.P.E.
              </a>
              <span style={{ opacity: 0.6, fontWeight: 400, fontSize: 13 }}>x</span>
              <strong
                style={{
                  fontSize: 20,
                  fontFamily: 'var(--font-heading)',
                  letterSpacing: 'var(--font-heading-tracking)',
                }}>
                {availableThemes.find(t => t.id === theme)?.label ?? ''}
              </strong>
            </>
          )}
        </div>
      </div>
    </Gate>
  );
}
