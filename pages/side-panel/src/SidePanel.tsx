import { useEntitlement } from './auth/useEntitlement';
import { useGoogleSignIn } from './auth/useGoogleSignIn';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme, THEME_FAMILIES } from './useTheme';
import CreateIssueView from './views/CreateIssueView';
import HomeView from './views/HomeView';
import { PaywallView } from './views/PaywallView';
import { RedeemKeyView } from './views/RedeemKeyView';
import { SignInView } from './views/SignInView';
import { DotGridBackground } from '@extension/ui';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { VideoUploadStatus } from './views/HomeView';
import type { BrowserMetadata, CaptureCompleteMessage, RecordingCompleteMessage } from '@extension/shared';
import type { ReactNode } from 'react';

type View = 'home' | 'create-issue';
type RecordingData = RecordingCompleteMessage['payload'] & { videoDataUrl?: string };

const Gate = ({ children }: { children: ReactNode }) => {
  const { state: auth, signIn, signOut } = useGoogleSignIn();
  const accessToken = auth.status === 'signed-in' ? auth.accessToken : null;
  const { state: ent, refresh } = useEntitlement(accessToken);
  const [redeeming, setRedeeming] = useState(false);
  const postSubTransitionRef = useRef(false);

  // When the user's plan first unlocks (pay → webhook → entitlement refetch),
  // swap the pricing tab for the onboarding tour. Fires at most once per load
  // of the side panel and is gated on the persistent `onboardingCompleted`
  // flag so returning users don't get the tour shoved in their face.
  useEffect(() => {
    if (ent.status !== 'loaded') return;
    const status = ent.claims.status;
    if (status !== 'trialing' && status !== 'active') return;
    if (postSubTransitionRef.current) return;
    postSubTransitionRef.current = true;

    void (async () => {
      const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
      if (onboardingCompleted) return;

      const onboardingUrl = chrome.runtime.getURL('onboarding/index.html');
      const pricingUrl = 'https://glitches.studionope.nl/pricing';
      const tabs = await chrome.tabs.query({});
      const onboardingOpen = tabs.some(t => t.url === onboardingUrl);

      if (!onboardingOpen) void chrome.tabs.create({ url: onboardingUrl });

      // Pricing tab is now dead weight — close whichever instances are open.
      for (const tab of tabs) {
        if (tab.id && tab.url?.startsWith(pricingUrl)) void chrome.tabs.remove(tab.id);
      }
    })();
  }, [ent]);

  // Escape hatch shown on every state that happens AFTER sign-in but before
  // the user is entitled — without it, anyone who signed in with the wrong
  // Google account or hit the device cap had to uninstall to recover.
  const switchAccount = (
    <button
      onClick={() => void signOut()}
      style={{
        marginTop: 16,
        background: 'transparent',
        border: 'none',
        color: 'var(--nope-text-tertiary)',
        fontSize: 12,
        cursor: 'pointer',
        textDecoration: 'underline',
      }}>
      Use a different account
    </button>
  );

  if (auth.status === 'idle' || auth.status === 'signing-in' || auth.status === 'error') {
    return (
      <SignInView
        onSignIn={() => signIn(true)}
        signingIn={auth.status === 'signing-in'}
        error={auth.status === 'error' ? auth.message : undefined}
      />
    );
  }
  if (ent.status === 'loading')
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span>Loading…</span>
        {switchAccount}
      </div>
    );
  if (ent.status === 'error' && ent.code === 'device_limit_exceeded') {
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span>Device limit reached. Open Settings to manage devices.</span>
        {switchAccount}
      </div>
    );
  }
  if (ent.status === 'error')
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span>Error: {ent.message}</span>
        {switchAccount}
      </div>
    );
  if (ent.claims.status === 'active' || ent.claims.status === 'trialing') return <>{children}</>;
  if (redeeming && accessToken) {
    return (
      <RedeemKeyView
        accessToken={accessToken}
        onSuccess={async () => {
          setRedeeming(false);
          // Invalidate cached JWT — it was minted before the redeem and still says status:'none'.
          await chrome.storage.local.remove('auth.entitlementCache');
          await refresh();
        }}
        onCancel={() => setRedeeming(false)}
      />
    );
  }
  return (
    <PaywallView
      email={ent.claims.email}
      onRedeemKey={() => setRedeeming(true)}
      onSignOut={() => void signOut()}
      onRefresh={async () => {
        await chrome.storage.local.remove('auth.entitlementCache');
        await refresh();
      }}
    />
  );
};

export default function SidePanel() {
  const suppressOverlayResetRef = useRef(false);
  // Tracks whether a submitted issue URL is being shown — prevents tab-switch from clearing it
  const successUrlRef = useRef('');
  const [view, setView] = useState<View>('home');
  const [captureData, setCaptureData] = useState<CaptureCompleteMessage['payload'] | null>(null);
  const [browserMetadata, setBrowserMetadata] = useState<BrowserMetadata | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { family, mode, cycleFamily, cycleMode } = useTheme();
  const baseTheme = mode; // Legacy alias used throughout the component + child props
  const online = useOnlineStatus();
  const [recordingData, setRecordingData] = useState<RecordingData | null>(null);
  const [videoUploadStatus, setVideoUploadStatus] = useState<VideoUploadStatus | null>(null);
  const isRecordingRef = useRef(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [jiraConnected, setJiraConnected] = useState(false);
  const [productiveConnected, setProductiveConnected] = useState(false);
  const [connectionsReady, setConnectionsReady] = useState(false);
  const [themeVeil, setThemeVeil] = useState(false);
  // "Use as screenshot/recording tool without connecting a platform" —
  // once dismissed, skip the Connect-a-platform empty state even when
  // no tracker is configured. Persisted so the decision survives
  // reloads; re-appears only if the user explicitly clears it.
  const [skipConnectorGate, setSkipConnectorGate] = useState(false);
  const [hideThemeBranding, setHideThemeBranding] = useState(false);

  // Load skip-connector + hide-branding flags from storage on mount
  useEffect(() => {
    chrome.storage.local.get(['skipConnectorGate', 'hideThemeBranding'], result => {
      if (result.skipConnectorGate === true) setSkipConnectorGate(true);
      setHideThemeBranding(result.hideThemeBranding === true);
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('hideThemeBranding' in changes) setHideThemeBranding(changes.hideThemeBranding.newValue === true);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const dismissConnectorGate = useCallback(() => {
    setSkipConnectorGate(true);
    void chrome.storage.local.set({ skipConnectorGate: true });
  }, []);

  /** Cross-fade the side panel + page when switching themes. applyFn runs at the midpoint. */
  const transitionTheme = useCallback((applyFn: () => void) => {
    setThemeVeil(true);
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.id)
        chrome.tabs.sendMessage(tab.id, { type: 'THEME_TRANSITION', payload: { phase: 'out' } }).catch(() => {});
    });
    setTimeout(() => {
      applyFn();
      setThemeVeil(false);
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab?.id)
          chrome.tabs.sendMessage(tab.id, { type: 'THEME_TRANSITION', payload: { phase: 'in' } }).catch(() => {});
      });
    }, 180);
  }, []);

  const cycleBaseTheme = useCallback(() => {
    transitionTheme(() => cycleMode());
  }, [cycleMode, transitionTheme]);

  const cycleThemeFamily = useCallback(() => {
    transitionTheme(() => cycleFamily());
  }, [cycleFamily, transitionTheme]);

  const openSettings = (section?: string) => {
    void chrome.runtime.sendMessage({
      type: 'OPEN_OPTIONS_PAGE',
      payload: { section },
    });
  };

  const recheckConnections = useCallback(() => {
    const githubPromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    const jiraPromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    const productivePromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_PRODUCTIVE_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    void Promise.all([githubPromise, jiraPromise, productivePromise]).then(([github, jira, productive]) => {
      setGithubConnected(github);
      setJiraConnected(jira);
      setProductiveConnected(productive);
      setConnectionsReady(true);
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
      // The new useTheme hook writes the `data-theme` attribute itself whenever
      // themeFamily/theme changes in storage — no need to re-apply here. The
      // storage listener in useTheme keeps the DOM in sync with other surfaces
      // (options page, other side-panel instances).
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [recheckConnections, transitionTheme]);

  // useTheme handles the prefers-color-scheme listener internally when mode === 'auto'.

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
      // Don't reset if the success screen is showing — user should still be able to see it
      if (view === 'create-issue' && !successUrlRef.current) {
        setView('home');
        setCaptureData(null);
        setBrowserMetadata(null);
        setRecordingData(null);
        setVideoUploadStatus(null);
      }
    };
    const onUpdated = (_tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if ((changeInfo.url || changeInfo.status === 'loading') && view === 'create-issue' && !successUrlRef.current) {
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
    <div className="sidepanel-shell">
      <DotGridBackground />
      <div className="sidepanel-shell-gradient" />
      {!online && <div className="sidepanel-offline-banner">You are offline. Connect to report issues.</div>}
      <div className={`sidepanel-shell-content${themeVeil ? 'sidepanel-shell-content--veil' : ''}`}>
        <Gate>
          {view === 'home' && !connectionsReady ? null : view === 'home' &&
            !githubConnected &&
            !jiraConnected &&
            !productiveConnected &&
            !skipConnectorGate ? (
            <section className="sidepanel-empty-state">
              <div className="sidepanel-empty-state-icon-wrap">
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
              <h2 className="sidepanel-empty-state-title">Connect a platform or use as a screenshot tool</h2>
              <p className="sidepanel-empty-state-text">
                Connect an issue tracker to file bugs with one click, or skip and use Glitches just for screenshots and
                screen recordings.
              </p>
              <button onClick={() => openSettings()} className="sidepanel-empty-state-btn">
                Open Settings
              </button>
              <button
                onClick={dismissConnectorGate}
                style={{
                  marginTop: 12,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--nope-text-tertiary)',
                  fontSize: 12,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}>
                Use without an issue tracker
              </button>
            </section>
          ) : view === 'home' ? (
            <HomeView
              key={refreshKey}
              onOpenSettings={(section?: string) => openSettings(section)}
              themeLabel={THEME_FAMILIES.find(f => f.value === family)?.label ?? 'Classic'}
              baseTheme={baseTheme}
              onCycleBaseTheme={cycleBaseTheme}
              onCycleThemeFamily={cycleThemeFamily}
              themeFamily={family}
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
              productiveConnected={productiveConnected}
              onBack={() => {
                setView('home');
                setCaptureData(null);
                setRecordingData(null);
                setVideoUploadStatus(null);
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
              onDismissOverlay={(url?: string) => {
                suppressOverlayResetRef.current = true;
                if (url) successUrlRef.current = url;
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
              onSuccess={() => {
                successUrlRef.current = '';
                setView('home');
                setCaptureData(null);
                setRecordingData(null);
                setVideoUploadStatus(null);
                chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
                });
              }}
            />
          )}
        </Gate>
      </div>
      <footer className={`sidepanel-footer${themeVeil ? 'sidepanel-footer--veil' : ''}`}>
        {family === 'classic' || hideThemeBranding ? (
          <a href="https://studionope.nl" target="_blank" rel="noopener noreferrer" className="sidepanel-footer-link">
            Built by <strong>Studio N.O.P.E.</strong>
          </a>
        ) : (
          <>
            <a href="https://studionope.nl" target="_blank" rel="noopener noreferrer" className="sidepanel-footer-link">
              Studio N.O.P.E.
            </a>
            <span className="sidepanel-footer-separator">x</span>
            <strong className="sidepanel-footer-brand">
              {THEME_FAMILIES.find(f => f.value === family)?.label ?? ''}
            </strong>
          </>
        )}
      </footer>
    </div>
  );
}
