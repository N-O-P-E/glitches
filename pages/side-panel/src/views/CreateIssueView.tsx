import AssigneeSelect from '../components/AssigneeSelect';
import LabelSelect from '../components/LabelSelect';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { VideoUploadStatus } from './HomeView';
import type { BrowserMetadata, AutoFixSettings, RecordingCompleteMessage } from '@extension/shared';

interface CaptureData {
  screenshotDataUrl: string;
  annotatedScreenshotDataUrl: string;
  region?: { x: number; y: number; width: number; height: number };
  pageUrl: string;
  viewportWidth: number;
  viewportHeight: number;
  htmlSnippet?: string;
  browserMetadata?: BrowserMetadata;
}

interface CreateIssueViewProps {
  captureData: CaptureData | null;
  browserMetadata: BrowserMetadata | null;
  recordingData?: RecordingCompleteMessage['payload'] | null;
  videoUploadStatus?: VideoUploadStatus | null;
  onBack: () => void;
  onSuccess: () => void;
}

const colors = {
  bgPrimary: 'var(--bg-primary)',
  inputBg: 'var(--bg-input)',
  border: 'var(--border-default)',
  textPrimary: 'var(--text-primary)',
  textSecondary: 'var(--text-secondary)',
  textMuted: 'var(--text-muted)',
  success: 'var(--status-success)',
  error: 'var(--status-error)',
} as const;

export default function CreateIssueView({
  captureData,
  browserMetadata,
  recordingData,
  videoUploadStatus,
  onBack,
  onSuccess,
}: CreateIssueViewProps) {
  const [description, setDescription] = useState('');
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [selectedRepo, setSelectedRepo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Auto-fix state
  const [autoFixAvailable, setAutoFixAvailable] = useState(false);
  const [autoFixChecked, setAutoFixChecked] = useState(false);
  const [repoHasSecret, setRepoHasSecret] = useState<boolean | null>(null);
  const [repoHasWorkflow, setRepoHasWorkflow] = useState<boolean | null>(null);
  const [selectedBranch, setSelectedBranch] = useState('');

  // Repo + branch selector state
  const [repos, setRepos] = useState<string[]>([]);
  const [branches, setBranches] = useState<Array<{ name: string; default: boolean }>>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);

  const [liveBrowserMetadata, setLiveBrowserMetadata] = useState<BrowserMetadata | null>(browserMetadata);

  useEffect(() => {
    chrome.storage.local.get(['selectedRepo', 'selectedBranch', 'repoList']).then(result => {
      if (result.selectedRepo) setSelectedRepo(result.selectedRepo as string);
      if (result.selectedBranch) setSelectedBranch(result.selectedBranch as string);
      if (result.repoList) setRepos(result.repoList as string[]);
    });
    // Check if auto-fix is available and load default preference
    chrome.storage.local.get('autoFixSettings').then(result => {
      if (result.autoFixSettings) {
        const settings = result.autoFixSettings as AutoFixSettings;
        const available = !!settings.anthropicApiKey;
        setAutoFixAvailable(available);
        if (settings.autoFixByDefault) setAutoFixChecked(true);
      }
    });
  }, []);

  // Fetch branches when repo changes
  useEffect(() => {
    if (!selectedRepo) return;
    setBranchesLoading(true);
    chrome.runtime.sendMessage(
      { type: 'FETCH_BRANCHES', payload: { repo: selectedRepo } },
      (response: { success: boolean; branches?: Array<{ name: string; default: boolean }> }) => {
        setBranchesLoading(false);
        if (response?.success && response.branches) {
          setBranches(response.branches);
          chrome.storage.local.get('selectedBranch').then(result => {
            const saved = result.selectedBranch as string | undefined;
            if (saved && response.branches!.some(b => b.name === saved)) {
              setSelectedBranch(saved);
            } else {
              const defaultBranch = response.branches!.find(b => b.default)?.name ?? '';
              setSelectedBranch(defaultBranch);
              chrome.storage.local.set({ selectedBranch: defaultBranch });
            }
          });
        }
      },
    );
  }, [selectedRepo]);

  // Check if selected repo has the ANTHROPIC_API_KEY secret and workflow file
  useEffect(() => {
    if (!autoFixAvailable || !selectedRepo) return;
    setRepoHasSecret(null);
    setRepoHasWorkflow(null);
    chrome.runtime.sendMessage(
      { type: 'CHECK_REPO_SECRET', payload: { repo: selectedRepo, secretName: 'ANTHROPIC_API_KEY' } },
      (response: { success: boolean; exists?: boolean }) => {
        if (response?.success) {
          const exists = !!response.exists;
          setRepoHasSecret(exists);
          // Read fresh from storage to avoid stale state
          chrome.storage.local.get('autoFixSettings').then(result => {
            const s = result.autoFixSettings as AutoFixSettings | undefined;
            if (exists && s?.autoFixByDefault) setAutoFixChecked(true);
            else if (!exists) setAutoFixChecked(false);
          });
        }
      },
    );
    chrome.runtime.sendMessage(
      { type: 'CHECK_REPO_WORKFLOW', payload: { repo: selectedRepo } },
      (response: { success: boolean; exists?: boolean }) => {
        if (response?.success) setRepoHasWorkflow(!!response.exists);
      },
    );
  }, [autoFixAvailable, selectedRepo]);

  // Listen for BROWSER_METADATA directly in this component
  useEffect(() => {
    const listener = (message: { type: string; payload?: BrowserMetadata }) => {
      if (message.type === 'BROWSER_METADATA' && message.payload) {
        setLiveBrowserMetadata(message.payload);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // Update when prop changes
  useEffect(() => {
    if (browserMetadata) setLiveBrowserMetadata(browserMetadata);
  }, [browserMetadata]);

  // Keep a ref to the latest captureData for the async submit flow
  const captureDataRef = useRef(captureData);
  captureDataRef.current = captureData;

  const handleSubmit = useCallback(async () => {
    if (submitting || !selectedRepo) return;
    setSubmitting(true);
    setError('');

    try {
      // If no capture data yet, request it from the content-UI overlay
      let data = captureDataRef.current;
      if (!data && recordingData) {
        // Recording-only flow: take a quick screenshot as thumbnail for the issue
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const pageUrl = recordingData.pageUrl || tab?.url || '';
        const screenshotDataUrl = tab?.windowId
          ? await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 80 })
          : '';
        data = {
          screenshotDataUrl,
          annotatedScreenshotDataUrl: screenshotDataUrl,
          pageUrl,
          viewportWidth: window.screen.width,
          viewportHeight: window.screen.height,
        };
      } else if (!data) {
        // Request capture — background forwards to content-UI, which sends CAPTURE_COMPLETE
        try {
          await chrome.runtime.sendMessage({ type: 'REQUEST_CAPTURE' });
        } catch (sendErr) {
          throw new Error(
            `Could not reach the page overlay. Make sure the overlay is open and the page is not a chrome:// page. (${sendErr instanceof Error ? sendErr.message : 'Unknown'})`,
          );
        }
        // Wait for CAPTURE_COMPLETE
        data = await new Promise<CaptureData>((resolve, reject) => {
          const timeout = setTimeout(
            () =>
              reject(
                new Error(
                  'Capture timed out after 10s. The overlay may have been closed or the page may have navigated. Try opening a tool (Select/Canvas) first, then submit.',
                ),
              ),
            10000,
          );
          const listener = (msg: { type: string; payload?: CaptureData }) => {
            if (msg.type === 'CAPTURE_COMPLETE' && msg.payload) {
              clearTimeout(timeout);
              chrome.runtime.onMessage.removeListener(listener);
              resolve(msg.payload);
            }
          };
          chrome.runtime.onMessage.addListener(listener);
        });
      }

      const response = (await chrome.runtime.sendMessage({
        type: 'CREATE_ISSUE',
        payload: {
          description,
          screenshotDataUrl: data.screenshotDataUrl,
          annotatedScreenshotDataUrl: data.annotatedScreenshotDataUrl,
          region: data.region,
          pageUrl: data.pageUrl,
          viewportWidth: data.viewportWidth,
          viewportHeight: data.viewportHeight,
          htmlSnippet: data.htmlSnippet,
          browserMetadata: data.browserMetadata,
          labels: selectedLabels,
          assignee: selectedAssignee || undefined,
          branch: selectedBranch || undefined,
          autoFix: autoFixChecked && autoFixAvailable,
          ...(recordingData?.videoUrl
            ? {
                videoUrl: recordingData.videoUrl,
                videoDurationMs: recordingData.durationMs,
              }
            : {}),
        },
      })) as { success: boolean; issueUrl?: string; error?: string; autoFixResult?: string; autoFixError?: string };

      if (response?.success) {
        // Open the issue in a new tab and dismiss the overlay immediately
        if (response.issueUrl) {
          chrome.tabs.create({ url: response.issueUrl, active: false });
        }
        onSuccess();
      } else {
        setError(response?.error ?? 'Failed to create issue');
        setSubmitting(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create issue');
      setSubmitting(false);
    }
  }, [
    submitting,
    selectedRepo,
    description,
    selectedLabels,
    selectedAssignee,
    selectedBranch,
    autoFixChecked,
    autoFixAvailable,
    recordingData,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSubmit();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit]);

  return (
    <div
      style={{
        flex: 1,
        background: colors.bgPrimary,
        color: colors.textPrimary,
        boxSizing: 'border-box',
        minHeight: '100%',
      }}>
      {/* Header */}
      <div style={{ padding: '28px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={onBack}
          style={{
            background: 'none',
            border: 'none',
            color: colors.textPrimary,
            cursor: 'pointer',
            fontSize: 20,
            padding: '0 4px',
            lineHeight: 1,
            display: 'flex',
            alignItems: 'center',
            transition: 'all 0.15s',
          }}
          aria-label="Back">
          &#8592;
        </button>
        <h1
          style={{
            fontSize: 26,
            margin: 0,
            color: colors.textPrimary,
            lineHeight: 1.2,
          }}>
          Create Issue
        </h1>
      </div>

      <div style={{ padding: '12px 20px 20px' }}>
        {/* Video upload status */}
        {videoUploadStatus && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              marginBottom: 12,
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 500,
              background:
                videoUploadStatus.status === 'uploading'
                  ? 'var(--bg-input)'
                  : videoUploadStatus.status === 'success'
                    ? 'rgba(34, 197, 94, 0.1)'
                    : 'rgba(239, 68, 68, 0.1)',
              color:
                videoUploadStatus.status === 'uploading'
                  ? 'var(--text-secondary)'
                  : videoUploadStatus.status === 'success'
                    ? 'var(--status-success)'
                    : 'var(--status-error)',
              border: `1px solid ${
                videoUploadStatus.status === 'uploading'
                  ? 'var(--border-default)'
                  : videoUploadStatus.status === 'success'
                    ? 'rgba(34, 197, 94, 0.2)'
                    : 'rgba(239, 68, 68, 0.2)'
              }`,
            }}>
            {videoUploadStatus.status === 'uploading' && (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}>
                <path
                  d="M21.25 12C21.25 17.1086 17.1086 21.25 12 21.25C6.89137 21.25 2.75 17.1086 2.75 12C2.75 6.89137 6.89137 2.75 12 2.75C17.1086 2.75 21.25 6.89137 21.25 12Z"
                  stroke="currentColor"
                  strokeOpacity="0.3"
                  strokeWidth="1.5"
                />
                <path
                  d="M21.25 12C21.25 17.1086 17.1086 21.25 12 21.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
            {videoUploadStatus.status === 'success' && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                <path
                  d="M5 13l4 4L19 7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <span style={{ flex: 1 }}>
              {videoUploadStatus.status === 'uploading' && 'Processing recording...'}
              {videoUploadStatus.status === 'success' && 'Recording ready'}
              {videoUploadStatus.status === 'error' && 'Recording failed — issue will be created without video'}
            </span>
            {videoUploadStatus.status === 'success' && videoUploadStatus.videoUrl && (
              <a
                href={videoUploadStatus.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: 'inherit',
                  opacity: 0.7,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  textDecoration: 'none',
                  flexShrink: 0,
                  transition: 'opacity 0.15s',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.opacity = '1';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.opacity = '0.7';
                }}>
                Preview
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M10 5.25H6.75C5.64543 5.25 4.75 6.14543 4.75 7.25V17.25C4.75 18.3546 5.64543 19.25 6.75 19.25H16.75C17.8546 19.25 18.75 18.3546 18.75 17.25V14M14.75 4.75H19.25M19.25 4.75V9.25M19.25 4.75L11 13"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </a>
            )}
          </div>
        )}

        {/* Repo + Branch selectors */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          {/* Repo selector */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
              Repository
            </span>
            <select
              value={selectedRepo}
              onChange={e => {
                const repo = e.target.value;
                setSelectedRepo(repo);
                setSelectedBranch('');
                setBranches([]);
                chrome.storage.local.set({ selectedRepo: repo, selectedBranch: '' });
              }}
              style={{
                width: '100%',
                backgroundColor: 'var(--bg-input)',
                border: `1px solid var(--border-default)`,
                borderRadius: 8,
                padding: '8px 10px',
                color: 'var(--text-primary)',
                fontSize: 13,
                outline: 'none',
                cursor: 'pointer',
                appearance: 'none' as const,
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 8px center',
                backgroundSize: '10px 10px',
                paddingRight: 26,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                boxSizing: 'border-box',
                lineHeight: '1.4',
              }}>
              {repos.map(r => (
                <option key={r} value={r}>
                  {r.split('/')[1] ?? r}
                </option>
              ))}
            </select>
          </div>

          {/* Branch selector — always reserve space while loading, hide when only 1 branch */}
          {selectedRepo && (branchesLoading || branches.length > 1) && (
            <div style={{ flex: '0 0 auto', minWidth: 90, maxWidth: 130 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
                Branch
              </span>
              <div style={{ position: 'relative' }}>
                <select
                  value={selectedBranch}
                  disabled={branchesLoading}
                  onChange={e => {
                    const b = e.target.value;
                    setSelectedBranch(b);
                    chrome.storage.local.set({ selectedBranch: b });
                  }}
                  style={{
                    width: '100%',
                    backgroundColor: branchesLoading ? 'transparent' : 'var(--bg-input)',
                    border: `1px solid var(--border-default)`,
                    borderRadius: 8,
                    padding: '8px 10px',
                    color: branchesLoading ? 'transparent' : 'var(--text-primary)',
                    fontSize: 13,
                    outline: 'none',
                    cursor: branchesLoading ? 'default' : 'pointer',
                    appearance: 'none' as const,
                    backgroundImage: branchesLoading
                      ? 'none'
                      : `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'right 8px center',
                    backgroundSize: '10px 10px',
                    paddingRight: branchesLoading ? 10 : 26,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    boxSizing: 'border-box',
                    lineHeight: '1.4',
                    transition: 'color 0.15s',
                  }}>
                  {branches.map(b => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                  {branchesLoading && <option value="">—</option>}
                </select>
                {/* Skeleton overlay while loading */}
                {branchesLoading && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 7,
                      background: 'var(--bg-input)',
                      overflow: 'hidden',
                      pointerEvents: 'none',
                    }}>
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                          'linear-gradient(90deg, transparent 0%, var(--border-subtle) 50%, transparent 100%)',
                        backgroundSize: '200% 100%',
                        animation: 'shimmer 1.2s ease-in-out infinite',
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Description */}
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6, display: 'block' }}>
          Description
        </span>
        <textarea
          placeholder="Describe the issue..."
          value={description}
          onChange={e => setDescription(e.target.value)}
          style={{
            width: '100%',
            minHeight: 100,
            background: colors.inputBg,
            border: `1px solid ${colors.border}`,
            borderRadius: 8,
            padding: '12px 14px',
            color: colors.textPrimary,
            fontSize: 14,
            outline: 'none',
            resize: 'vertical',
            boxSizing: 'border-box',
            transition: 'all 0.15s',
          }}
        />

        {/* Labels & Assignee */}
        {selectedRepo && (
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <LabelSelect repo={selectedRepo} selected={selectedLabels} onChange={setSelectedLabels} />
            <AssigneeSelect repo={selectedRepo} selected={selectedAssignee} onChange={setSelectedAssignee} />
          </div>
        )}

        {/* Error message */}
        {error && (
          <div
            style={{
              marginTop: 12,
              padding: '10px 14px',
              background: 'var(--error-10)',
              border: `1px solid var(--error-30)`,
              borderRadius: 8,
              fontSize: 12,
              color: colors.error,
              lineHeight: 1.5,
              wordBreak: 'break-word' as const,
            }}>
            <span
              dangerouslySetInnerHTML={{
                __html: error.replace(
                  /(https?:\/\/[^\s]+)/g,
                  '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#c4b5fd;word-break:break-all">$1</a>',
                ),
              }}
            />
            <button
              onClick={() => {
                setError('');
                void handleSubmit();
              }}
              style={{
                background: 'none',
                border: 'none',
                color: colors.textMuted,
                cursor: 'pointer',
                fontSize: 11,
                textDecoration: 'underline',
                padding: 0,
                marginTop: 6,
                display: 'block',
                marginLeft: 8,
                transition: 'all 0.15s',
              }}>
              Retry
            </button>
          </div>
        )}

        {/* Browser & Environment info */}
        {liveBrowserMetadata && (
          <>
            <span
              style={{
                fontSize: 12,
                color: 'var(--text-secondary)',
                marginTop: 14,
                marginBottom: 6,
                display: 'block',
              }}>
              Environment
            </span>
            <div
              style={{
                padding: '10px 12px',
                background: 'var(--bg-input)',
                border: `1px solid ${colors.border}`,
                borderRadius: 8,
                fontSize: 11,
                color: colors.textSecondary,
                lineHeight: 1.7,
              }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ background: 'var(--border-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                  {liveBrowserMetadata.browser.name} {liveBrowserMetadata.browser.version}
                </span>
                <span style={{ background: 'var(--border-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                  {liveBrowserMetadata.os.name} {liveBrowserMetadata.os.version}
                </span>
                <span style={{ background: 'var(--border-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                  {liveBrowserMetadata.device.screenWidth}×{liveBrowserMetadata.device.screenHeight} @
                  {liveBrowserMetadata.device.pixelRatio}x
                </span>
                <span style={{ background: 'var(--border-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                  {liveBrowserMetadata.device.colorScheme}
                </span>
              </div>
              {liveBrowserMetadata.shopify && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px solid ${colors.border}`,
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}>
                  <span
                    style={{
                      background: 'var(--accent-10)',
                      color: 'var(--accent-link)',
                      padding: '2px 6px',
                      borderRadius: 4,
                    }}>
                    {liveBrowserMetadata.shopify.storeName}
                  </span>
                  <span
                    style={{
                      background: 'var(--accent-10)',
                      color: 'var(--accent-link)',
                      padding: '2px 6px',
                      borderRadius: 4,
                    }}>
                    {liveBrowserMetadata.shopify.environment}
                  </span>
                  {liveBrowserMetadata.shopify.template && (
                    <span
                      style={{
                        background: 'var(--accent-10)',
                        color: 'var(--accent-link)',
                        padding: '2px 6px',
                        borderRadius: 4,
                      }}>
                      {liveBrowserMetadata.shopify.template}
                    </span>
                  )}
                  {liveBrowserMetadata.shopify.themeName && (
                    <span
                      style={{
                        background: 'var(--accent-10)',
                        color: 'var(--accent-link)',
                        padding: '2px 6px',
                        borderRadius: 4,
                      }}>
                      {liveBrowserMetadata.shopify.themeName}
                    </span>
                  )}
                  {liveBrowserMetadata.shopify.themeId && (
                    <span style={{ background: 'var(--border-subtle)', padding: '2px 6px', borderRadius: 4 }}>
                      Theme #{liveBrowserMetadata.shopify.themeId}
                    </span>
                  )}
                </div>
              )}
              {liveBrowserMetadata.consoleErrors.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px solid ${colors.border}`,
                    color: colors.textSecondary,
                    fontSize: 11,
                  }}>
                  {liveBrowserMetadata.consoleErrors.length} console{' '}
                  {liveBrowserMetadata.consoleErrors.length === 1 ? 'error' : 'errors'} detected
                </div>
              )}
            </div>
          </>
        )}

        {/* Submit button */}
        <button
          onClick={() => void handleSubmit()}
          disabled={submitting || !selectedRepo}
          style={{
            width: '100%',
            marginTop: 16,
            background: submitting || !selectedRepo ? 'var(--accent-gradient-disabled)' : 'var(--accent-gradient)',
            border: 'none',
            borderRadius: 10,
            padding: '13px',
            color: 'var(--text-on-accent)',
            fontSize: 15,
            fontWeight: 500,
            cursor: submitting || !selectedRepo ? 'not-allowed' : 'pointer',
            textAlign: 'center' as const,
            transition: 'all 0.15s',
          }}>
          {submitting ? (
            'Submitting...'
          ) : (
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              Submit Issue
              <span
                style={{
                  fontSize: 11,
                  opacity: 0.6,
                  background: 'rgba(255,255,255,0.15)',
                  padding: '2px 8px',
                  borderRadius: 5,
                  fontWeight: 400,
                  letterSpacing: '0.02em',
                }}>
                {'\u2318'} + Enter
              </span>
            </span>
          )}
        </button>

        {/* Auto-fix toggle — only show when repo has both secret AND workflow set up */}
        {autoFixAvailable && repoHasSecret === true && repoHasWorkflow === true && (
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 12,
              cursor: 'pointer',
              padding: '0 2px',
              transition: 'opacity 0.15s',
            }}>
            <span
              style={{
                fontSize: 13,
                color: autoFixChecked ? colors.textPrimary : colors.textSecondary,
                transition: 'color 0.15s',
              }}>
              Auto-fix with Claude Code
            </span>
            {/* Toggle switch */}
            <div
              style={{
                position: 'relative',
                width: 36,
                height: 20,
                borderRadius: 10,
                background: autoFixChecked ? 'var(--accent-hover)' : 'var(--border-default)',
                transition: 'background 0.2s',
                flexShrink: 0,
              }}>
              <div
                style={{
                  position: 'absolute',
                  top: 2,
                  left: autoFixChecked ? 18 : 2,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: 'var(--text-on-accent)',
                  transition: 'left 0.2s ease',
                  boxShadow: '0 1px 3px var(--shadow-dropdown)',
                }}
              />
            </div>
            <input
              type="checkbox"
              checked={autoFixChecked}
              onChange={e => setAutoFixChecked(e.target.checked)}
              aria-label="Auto-fix with Claude Code"
              style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
            />
          </label>
        )}
      </div>
    </div>
  );
}
