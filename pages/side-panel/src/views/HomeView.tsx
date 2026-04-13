import IssueCard from '../components/IssueCard';
import RepoSelector from '../components/RepoSelector';
import ToolButton from '../components/ToolButton';
import { SettingsCard, StatusDot, Icon, DotGridBackground } from '@extension/ui';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { PageIssue, RecordingCompleteMessage } from '@extension/shared';

interface VideoUploadStatus {
  status: 'uploading' | 'success' | 'error';
  videoUrl?: string;
  videoDataUrl?: string;
  error?: string;
}

interface HomeViewProps {
  onOpenSettings: (section?: string) => void;
  onMount?: () => void;
  themeLabel?: string;
  onRecordingComplete?: (data: RecordingCompleteMessage['payload']) => void;
  onRecordingStateChange?: (active: boolean) => void;
  onVideoUploadUpdate?: (status: VideoUploadStatus) => void;
}

/** Check and request optional cookies permission for video upload.
 *  MUST be called synchronously from a user gesture handler — async work before this will lose the gesture context. */
const requestVideoUploadPermissions = async (): Promise<boolean> => {
  const perms = { permissions: ['cookies' as const] };
  const granted = await chrome.permissions.contains(perms);
  if (granted) return true;
  return chrome.permissions.request(perms);
};

const fetchWithTimeout = (url: string, options: RequestInit = {}, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(id));
};

const API_TIMEOUT = 30_000;
const UPLOAD_TIMEOUT = 300_000;

const formatTime = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

/** Upload video via GitHub's user-attachments system (inline embed in issues).
 *  Delegates to background service worker which can set restricted headers like Cookie. */
const uploadViaUserAttachments = async (
  owner: string,
  repo: string,
  filename: string,
  contentType: string,
  blob: Blob,
  pat: string,
): Promise<string> => {
  // Get repo ID
  const repoRes = await fetchWithTimeout(
    `https://api.github.com/repos/${owner}/${repo}`,
    {
      headers: { Authorization: `Bearer ${pat}`, Accept: 'application/vnd.github+json' },
    },
    API_TIMEOUT,
  );
  if (!repoRes.ok) throw new Error('Failed to get repo');
  const repoData = await repoRes.json();
  const repositoryId = repoData.id;

  // Check we have the optional cookies permission before accessing cookies API
  const hasPerms = await chrome.permissions.contains({
    permissions: ['cookies'],
  });
  if (!hasPerms) throw new Error('MISSING_PERMISSIONS');

  // Get GitHub session cookies — use url for reliable matching across .github.com subdomains
  const cookies = await chrome.cookies.getAll({ url: 'https://github.com' });
  const cookieStr = cookies.map((c: chrome.cookies.Cookie) => `${c.name}=${c.value}`).join('; ');
  if (!cookieStr.includes('user_session'))
    throw new Error('No GitHub session — make sure you are logged into github.com');

  // Convert blob to ArrayBuffer for message transfer
  const videoArrayBuffer = await blob.arrayBuffer();

  // Send to background service worker which can set Cookie headers
  const response = (await chrome.runtime.sendMessage({
    type: 'UPLOAD_VIDEO_ATTACHMENT',
    payload: { repositoryId, fileName: filename, contentType, videoArrayBuffer, cookieStr },
  })) as { success: boolean; videoUrl?: string; error?: string };

  if (!response?.success || !response.videoUrl) {
    throw new Error(response?.error || 'Upload failed');
  }

  return response.videoUrl;
};

/** Fallback: upload video via GitHub release assets (download link) */
const uploadViaReleaseAsset = async (
  owner: string,
  repo: string,
  filename: string,
  contentType: string,
  blob: Blob,
  pat: string,
): Promise<string> => {
  const releaseTag = 'vir-screenshots';
  let releaseId: number;
  const releaseRes = await fetchWithTimeout(
    `https://api.github.com/repos/${owner}/${repo}/releases/tags/${releaseTag}`,
    {
      headers: { Authorization: `Bearer ${pat}`, Accept: 'application/vnd.github+json' },
    },
    API_TIMEOUT,
  );
  if (releaseRes.ok) {
    releaseId = (await releaseRes.json()).id;
  } else {
    const createRes = await fetchWithTimeout(
      `https://api.github.com/repos/${owner}/${repo}/releases`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tag_name: releaseTag,
          name: 'Visual Issue Screenshots',
          body: 'Screenshots uploaded by Visual Issue Reporter. Do not delete this release.',
        }),
      },
      UPLOAD_TIMEOUT,
    );
    releaseId = (await createRes.json()).id;
  }

  const arrayBuffer = await blob.arrayBuffer();
  const uploadRes = await fetchWithTimeout(
    `https://uploads.github.com/repos/${owner}/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(filename)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${pat}`, 'Content-Type': contentType },
      body: arrayBuffer,
    },
    UPLOAD_TIMEOUT,
  );
  if (!uploadRes.ok) throw new Error(`Upload failed: ${uploadRes.status}`);
  return (await uploadRes.json()).browser_download_url;
};

export default function HomeView({
  onOpenSettings,
  onMount,
  onRecordingComplete,
  onRecordingStateChange,
  onVideoUploadUpdate,
}: HomeViewProps) {
  const [repos, setRepos] = useState<string[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [activeTool, setActiveTool] = useState<'select' | 'pencil' | 'inspect' | null>(null);
  const [issues, setIssues] = useState<PageIssue[]>([]);
  const [loading, setLoading] = useState(false);
  const [patConnected, setPatConnected] = useState(false);
  const [branches, setBranches] = useState<Array<{ name: string; default: boolean }>>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [branchesLoading, setBranchesLoading] = useState(false);

  // JIRA state
  const [jiraConnected, setJiraConnected] = useState(false);
  const [selectedJiraProject, setSelectedJiraProject] = useState('');
  const [jiraProjectName, setJiraProjectName] = useState('');

  // Recording state
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState('');
  const [micEnabled, setMicEnabled] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef(0);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Refs for mid-recording mic toggle
  const audioCtxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    onMount?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load settings from storage
  useEffect(() => {
    chrome.storage.local.get(['repoList', 'selectedRepo']).then(result => {
      const repoList = (result.repoList as string[]) ?? [];
      if (repoList.length) setRepos(repoList);
      if (result.selectedRepo) setSelectedRepo(result.selectedRepo as string);
    });
    chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (response: { connected: boolean }) => {
      setPatConnected(!!response?.connected);
    });
    // Load JIRA status
    chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (response: { connected: boolean }) => {
      setJiraConnected(!!response?.connected);
    });
    chrome.storage.local.get(['selectedJiraProject', 'jiraProjectList'], result => {
      if (result.selectedJiraProject) {
        setSelectedJiraProject(result.selectedJiraProject as string);
        // Find project name from cached list
        const projects = result.jiraProjectList as Array<{ key: string; name: string }> | undefined;
        if (projects) {
          const proj = projects.find(p => p.key === result.selectedJiraProject);
          if (proj) setJiraProjectName(proj.name);
        }
      }
    });
  }, []);

  // Listen for tool switch messages from content-UI
  useEffect(() => {
    const listener = (message: { type: string; payload?: { tool: string } }) => {
      if (message.type === 'TOOL_SWITCHED') {
        const tool = message.payload?.tool;
        setActiveTool(tool ? (tool as 'select' | 'pencil' | 'inspect') : null);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // Recording timer
  useEffect(() => {
    if (recording) {
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [recording]);

  // Fetch issues when repo changes or on mount
  const fetchIssues = useCallback(async () => {
    if (!selectedRepo) return;
    setLoading(true);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url) return;
      const response = await chrome.runtime.sendMessage({
        type: 'FETCH_PAGE_ISSUES',
        payload: { pageUrl: tab.url },
      });
      if (response?.success && response.issues) {
        setIssues(response.issues as PageIssue[]);
      }
    } catch (err) {
      console.error('[VIR] Failed to fetch page issues:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedRepo]);

  useEffect(() => {
    void fetchIssues();
  }, [fetchIssues]);

  // Re-fetch issues when the active tab URL changes or user switches tabs
  useEffect(() => {
    const onUpdated = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (changeInfo.url || changeInfo.status === 'complete') {
        // Only respond to updates on the active tab in this window
        chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
          if (tab?.id === tabId) {
            setToolError('');
            setActiveTool(null);
            void fetchIssues();
          }
        });
      }
    };
    const onActivated = () => {
      setToolError('');
      setActiveTool(null);
      void fetchIssues();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onActivated.addListener(onActivated);
    return () => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onActivated.removeListener(onActivated);
    };
  }, [fetchIssues]);

  const handleRepoChange = (repo: string) => {
    setSelectedRepo(repo);
    setSelectedBranch('');
    setBranches([]);
    chrome.storage.local.set({ selectedRepo: repo, selectedBranch: '' });
  };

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
          // Load saved branch or use default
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

  const [toolError, setToolError] = useState('');
  const [micHovered, setMicHovered] = useState(false);

  const handleToolClick = (tool: 'select' | 'pencil' | 'inspect') => {
    setActiveTool(tool);
    setToolError('');
    chrome.runtime.sendMessage(
      { type: 'ACTIVATE_TOOL', payload: { tool } },
      (response: { success: boolean; error?: string }) => {
        if (chrome.runtime.lastError || (response && !response.success)) {
          setActiveTool(null);
          const msg = response?.error ?? chrome.runtime.lastError?.message ?? 'Unknown error';
          if (msg.includes('Receiving end does not exist')) {
            setToolError('Refresh the page first, then try again.');
          } else {
            setToolError(msg);
          }
        }
      },
    );
  };

  const finishRecording = useCallback(
    async (blob: Blob, mimeType: string, durationMs: number) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const pageUrl = tab?.url ?? '';

      // Navigate to create-issue view immediately — upload happens in background
      onRecordingComplete?.({ mimeType, durationMs, pageUrl });
      onVideoUploadUpdate?.({ status: 'uploading' });

      try {
        // Always convert blob to data URL for JIRA attachment upload
        const videoDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed to read video blob'));
          reader.readAsDataURL(blob);
        });

        const { githubPat } = await chrome.storage.local.get('githubPat');
        const { selectedRepo } = await chrome.storage.local.get('selectedRepo');
        if (!githubPat || !selectedRepo) {
          // GitHub not configured (JIRA-only) — just use the data URL
          onVideoUploadUpdate?.({ status: 'success', videoDataUrl });
          return;
        }

        const [owner, repo] = selectedRepo.split('/');
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `recording-${timestamp}.${ext}`;
        const contentType = mimeType.split(';')[0] || `video/${ext}`;

        console.log('[VIR] Video blob size:', blob.size, 'bytes, type:', blob.type);

        // Try GitHub's user-attachments upload (renders inline in issues)
        // Request optional permissions first — must happen early in the gesture chain
        const hasVideoPerms = await requestVideoUploadPermissions();
        let videoUrl: string | undefined;
        try {
          if (!hasVideoPerms) throw new Error('MISSING_PERMISSIONS');
          videoUrl = await uploadViaUserAttachments(owner, repo, filename, contentType, blob, githubPat);
          console.log('[VIR] Video uploaded via user-attachments:', videoUrl);
        } catch (uploadErr) {
          console.warn('[VIR] User-attachments upload failed, falling back to release assets:', uploadErr);
          // Fall back to release asset upload (download link only)
          videoUrl = await uploadViaReleaseAsset(owner, repo, filename, contentType, blob, githubPat);
          console.log('[VIR] Video uploaded via release assets:', videoUrl);
        }

        // Provide both: videoUrl for GitHub issues, videoDataUrl for JIRA attachment
        onVideoUploadUpdate?.({ status: 'success', videoUrl, videoDataUrl });
      } catch (err) {
        console.error('[VIR] Video upload failed:', err);
        onVideoUploadUpdate?.({ status: 'error', error: err instanceof Error ? err.message : 'Upload failed' });
      }
    },
    [onRecordingComplete, onVideoUploadUpdate],
  );

  const handleRecordClick = async () => {
    if (recording) return;
    setRecordingError('');
    setToolError('');
    // Dismiss any active tool overlay before recording
    if (activeTool) {
      setActiveTool(null);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'DISMISS_OVERLAY' }).catch(() => {});
    }

    try {
      // Call getDisplayMedia directly from the side panel — proper previews, no offscreen doc needed
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
        selfBrowserSurface: 'exclude',
      } as DisplayMediaStreamOptions);

      // Always set up AudioContext so mic can be added mid-recording
      displayStreamRef.current = displayStream;
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const dest = audioCtx.createMediaStreamDestination();
      destRef.current = dest;

      // Connect tab audio (if any)
      const tabAudioTracks = displayStream.getAudioTracks();
      if (tabAudioTracks.length > 0) {
        const tabSource = audioCtx.createMediaStreamSource(new MediaStream(tabAudioTracks));
        tabSource.connect(dest);
      }

      // If mic is already enabled, connect it now
      let micStream: MediaStream | null = null;
      if (micEnabled) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = micStream;
          const micSource = audioCtx.createMediaStreamSource(micStream);
          micSource.connect(dest);
          micSourceRef.current = micSource;
        } catch (micErr) {
          console.warn('[VIR] Mic access failed, recording without mic:', micErr);
          setMicEnabled(false);
        }
      }

      // Create combined stream: display video + mixed audio from AudioContext
      const stream = new MediaStream([...displayStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);

      let mimeType = 'video/webm;codecs=vp8,opus';
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        mimeType = 'video/webm;codecs=vp9,opus';
      }

      chunksRef.current = [];
      recordingStartRef.current = Date.now();

      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e: BlobEvent) => {
        console.log('[VIR] Recording chunk:', e.data.size, 'bytes');
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        if (maxDurationTimerRef.current) clearTimeout(maxDurationTimerRef.current);
        const durationMs = Date.now() - recordingStartRef.current;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        // Stop all tracks from all streams
        displayStreamRef.current?.getTracks().forEach(t => t.stop());
        micStreamRef.current?.getTracks().forEach(t => t.stop());
        void audioCtxRef.current?.close();
        // Clear refs
        displayStreamRef.current = null;
        micStreamRef.current = null;
        micSourceRef.current = null;
        audioCtxRef.current = null;
        destRef.current = null;
        setRecording(false);
        onRecordingStateChange?.(false);
        setRecordingSeconds(0);
        // Dismiss the drawing overlay on the page
        chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
          if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'STOP_RECORDING_OVERLAY' }).catch(() => {});
        });
        void finishRecording(blob, mimeType, durationMs);
      };

      recorder.onerror = () => {
        displayStreamRef.current?.getTracks().forEach(t => t.stop());
        micStreamRef.current?.getTracks().forEach(t => t.stop());
        void audioCtxRef.current?.close();
        displayStreamRef.current = null;
        micStreamRef.current = null;
        micSourceRef.current = null;
        audioCtxRef.current = null;
        destRef.current = null;
        setRecording(false);
        onRecordingStateChange?.(false);
        setRecordingError('Recording failed');
      };

      // If user stops sharing via Chrome's "Stop sharing" button
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state === 'recording') recorder.stop();
      });

      recorder.start(); // No timeslice — produces a single valid WebM on stop
      setRecording(true);
      onRecordingStateChange?.(true);

      // Activate transparent drawing overlay on the page
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        chrome.tabs.sendMessage(activeTab.id, { type: 'ACTIVATE_RECORDING_OVERLAY' }).catch(() => {});
      }

      // Auto-stop after 60 seconds
      maxDurationTimerRef.current = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 60000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      if (msg.includes('Permission denied') || msg.includes('NotAllowedError')) {
        // User cancelled the picker — not an error
      } else {
        setRecordingError(msg);
      }
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      {/* ── Scrollable content ───────────────────────── */}
      <div
        className="relative z-[1] flex flex-col gap-[var(--nope-space-lg)] p-[var(--nope-space-lg)]"
        style={{ paddingBottom: 72 }}>
        {/* ── 1. Header ─────────────────────────────── */}
        <div className="flex items-start justify-between">
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: '-0.03em',
                lineHeight: 1.25,
                color: 'var(--nope-text-primary)',
              }}>
              Visual Issues
            </h1>
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 12,
                letterSpacing: '-0.01em',
                color: 'var(--nope-text-tertiary)',
              }}>
              Capture and report visual bugs
            </p>
          </div>
          <button
            className="icon-btn"
            onClick={() => onOpenSettings()}
            title="Settings"
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              border: '1px solid var(--nope-border)',
              background: 'var(--nope-bg-secondary)',
              cursor: 'pointer',
              color: 'var(--nope-text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              padding: 0,
              transition: 'all 150ms var(--nope-ease-out-cubic)',
            }}>
            <Icon name="settings" size="sm" />
          </button>
        </div>

        {/* ── 2. Actions Card ───────────────────────── */}
        <SettingsCard title="Actions">
          {/* Repo + branch selector */}
          <div className="card-section">
            <RepoSelector
              selectedRepo={selectedRepo}
              repos={repos}
              onChange={handleRepoChange}
              onOpenSettings={onOpenSettings}
            />
            {selectedRepo && (branchesLoading || branches.length > 1) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, height: 20, minWidth: 0 }}>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  style={{ color: 'var(--nope-text-tertiary)', flexShrink: 0 }}>
                  <path
                    d="M6 3v12M18 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM18 9a9 9 0 01-9 9"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {branchesLoading ? (
                  <span style={{ fontSize: 12, color: 'var(--nope-text-tertiary)' }}>Loading...</span>
                ) : (
                  <select
                    value={selectedBranch}
                    onChange={e => {
                      setSelectedBranch(e.target.value);
                      chrome.storage.local.set({ selectedBranch: e.target.value });
                    }}
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--nope-text-secondary)',
                      fontFamily: 'var(--font-body)',
                      fontSize: 12,
                      outline: 'none',
                      appearance: 'none',
                      WebkitAppearance: 'none',
                      cursor: 'pointer',
                      padding: '2px 0',
                      textDecoration: 'underline',
                      textDecorationColor: 'var(--nope-text-tertiary)',
                      textUnderlineOffset: '3px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      minWidth: 0,
                    }}>
                    {branches.map(b => (
                      <option key={b.name} value={b.name} style={{ background: 'var(--nope-bg-secondary)' }}>
                        {b.name}
                        {b.default ? ' (default)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Tool grid */}
          <div className="card-section card-section--divided" style={{ position: 'relative' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <ToolButton
                icon="select"
                label="Select"
                active={activeTool === 'select'}
                disabled={recording || (activeTool !== null && activeTool !== 'select')}
                onClick={() => handleToolClick('select')}
              />
              <ToolButton
                icon="pencil"
                label="Canvas"
                active={activeTool === 'pencil'}
                disabled={recording || (activeTool !== null && activeTool !== 'pencil')}
                onClick={() => handleToolClick('pencil')}
              />
              <ToolButton
                icon="inspect"
                label="Inspect"
                active={activeTool === 'inspect'}
                disabled={recording || (activeTool !== null && activeTool !== 'inspect')}
                onClick={() => handleToolClick('inspect')}
              />
              {!recording ? (
                <ToolButton
                  icon="record"
                  label="Record"
                  active={false}
                  disabled={!!activeTool}
                  onClick={handleRecordClick}
                />
              ) : (
                <button
                  onClick={handleStopRecording}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '14px 8px',
                    borderRadius: 16,
                    border: '1px solid rgba(238,85,85,0.3)',
                    background: 'var(--nope-accent-red-10)',
                    cursor: 'pointer',
                    fontFamily: 'var(--font-body)',
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--nope-accent-red)',
                    transition: 'all 150ms var(--nope-ease-out-cubic)',
                  }}>
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <rect width="10" height="10" rx="2" fill="currentColor" />
                  </svg>
                  <span>Stop</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.7 }}>
                    {formatTime(recordingSeconds)}
                  </span>
                </button>
              )}
            </div>

            {/* Mic toggle — full width below grid */}
            <button
              onClick={async () => {
                if (micEnabled) {
                  setMicEnabled(false);
                  if (recording && micSourceRef.current && micStreamRef.current) {
                    micSourceRef.current.disconnect();
                    micStreamRef.current.getTracks().forEach(t => t.stop());
                    micSourceRef.current = null;
                    micStreamRef.current = null;
                  }
                  return;
                }
                setRecordingError('');
                let micGranted = false;
                try {
                  const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                  if (recording && audioCtxRef.current && destRef.current) {
                    micStreamRef.current = testStream;
                    const micSource = audioCtxRef.current.createMediaStreamSource(testStream);
                    micSource.connect(destRef.current);
                    micSourceRef.current = micSource;
                  } else {
                    testStream.getTracks().forEach(t => t.stop());
                  }
                  setMicEnabled(true);
                  micGranted = true;
                } catch {
                  /* Side panel can't show prompts — open a tab instead */
                }
                if (micGranted) return;
                const result = await new Promise<boolean>(resolve => {
                  const listener = (msg: { type: string; granted?: boolean }) => {
                    if (msg.type === 'MIC_PERMISSION_RESULT') {
                      chrome.runtime.onMessage.removeListener(listener);
                      resolve(!!msg.granted);
                    }
                  };
                  chrome.runtime.onMessage.addListener(listener);
                  chrome.tabs.create({ url: chrome.runtime.getURL('mic-permission.html'), active: true });
                  setTimeout(() => {
                    chrome.runtime.onMessage.removeListener(listener);
                    resolve(false);
                  }, 120000);
                });
                if (result) {
                  setMicEnabled(true);
                  if (recording && audioCtxRef.current && destRef.current) {
                    try {
                      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                      micStreamRef.current = micStream;
                      const micSource = audioCtxRef.current.createMediaStreamSource(micStream);
                      micSource.connect(destRef.current);
                      micSourceRef.current = micSource;
                    } catch (micErr) {
                      console.warn('[VIR] Mic connect failed after permission grant:', micErr);
                    }
                  }
                } else {
                  setRecordingError('Microphone permission was not granted. Try again via the mic toggle.');
                }
              }}
              onMouseEnter={() => setMicHovered(true)}
              onMouseLeave={() => setMicHovered(false)}
              style={{
                marginTop: 8,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '14px 8px',
                background: micEnabled
                  ? 'var(--nope-accent-green-10)'
                  : micHovered
                    ? 'var(--nope-bg-tertiary)'
                    : 'var(--nope-bg-secondary)',
                border: `1px solid ${micEnabled ? 'rgba(0,166,126,0.25)' : micHovered ? 'var(--nope-border-hover)' : 'var(--nope-border)'}`,
                borderRadius: 16,
                cursor: 'pointer',
                fontFamily: 'var(--font-body)',
                fontSize: 13,
                fontWeight: 500,
                color: micEnabled
                  ? 'var(--nope-accent-green)'
                  : micHovered
                    ? 'var(--nope-text-primary)'
                    : 'var(--nope-text-secondary)',
                transition: 'all 150ms var(--nope-ease-out-cubic)',
              }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                {micEnabled ? (
                  <path
                    d="M12.0009 19C15.0764 19 17.7195 17.1489 18.8769 14.5M12.0009 19C8.92546 19 6.28233 17.1489 5.125 14.5M12.0009 19V21.25M12.0009 15.75C9.65372 15.75 7.75093 13.8472 7.75093 11.5V7C7.75093 4.65279 9.65372 2.75 12.0009 2.75C14.3481 2.75 16.2509 4.65279 16.2509 7V11.5C16.2509 13.8472 14.3481 15.75 12.0009 15.75Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M16.25 11.5V7C16.25 4.65279 14.3472 2.75 12 2.75C10.6334 2.75 9.41741 3.39504 8.63994 4.39727M3 3L7.75 7.75M7.75 7.75V11.5C7.75 13.8472 9.65279 15.75 12 15.75C13.0463 15.75 14.0043 15.3719 14.7449 14.7449M7.75 7.75L14.7449 14.7449M14.7449 14.7449L17.0474 17.0474M21 21L17.0474 17.0474M12 19C8.92453 19 6.2814 17.1489 5.12407 14.5M12 19V21.25M12 19C13.9439 19 15.715 18.2605 17.0474 17.0474"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
              {micEnabled ? 'Microphone on' : 'Microphone off'}
            </button>

            {toolError && (
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--nope-accent-red)' }}>{toolError}</p>
            )}
            {recordingError && (
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--nope-accent-red)' }}>{recordingError}</p>
            )}
          </div>
        </SettingsCard>

        {/* ── 3. Page Issues Card ───────────────────── */}
        <SettingsCard
          title="Page Issues"
          headerRight={
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                background: 'var(--nope-accent)',
                color: '#ffffff',
                borderRadius: 99,
                padding: '1px 7px',
                minWidth: 20,
                textAlign: 'center',
                display: 'inline-block',
              }}>
              {issues.length}
            </span>
          }>
          <div className="card-section">
            {loading && <p style={{ margin: 0, fontSize: 12, color: 'var(--nope-text-tertiary)' }}>Loading...</p>}
            {!loading && issues.length === 0 && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--nope-text-tertiary)' }}>
                No issues found for this page.
              </p>
            )}
            {!loading && issues.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {issues.map(issue => (
                  <IssueCard key={issue.number} issue={issue} />
                ))}
              </div>
            )}
          </div>
        </SettingsCard>

        {/* ── 4. Connectors Card ────────────────────── */}
        <SettingsCard title="Connectors">
          {/* GitHub row */}
          <button
            onClick={() => onOpenSettings?.('token')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--nope-space-md)',
              padding: 'var(--nope-card-padding)',
              width: '100%',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 150ms var(--nope-ease-out-cubic)',
            }}
            onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--nope-bg-tertiary)')}
            onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.background = 'transparent')}>
            <StatusDot status={patConnected ? 'green' : 'red'} />
            <span
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--nope-text-primary)',
                fontFamily: 'var(--font-body)',
              }}>
              GitHub
            </span>
            <span
              style={{
                marginLeft: 'auto',
                fontSize: 12,
                color: patConnected ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)',
                fontFamily: 'var(--font-body)',
              }}>
              {patConnected ? 'Connected' : 'Not connected'}
            </span>
            <Icon
              name="chevron-down"
              size="xs"
              className="text-text-tertiary flex-none"
              style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}
            />
          </button>

          {/* Jira row */}
          <button
            onClick={() => onOpenSettings?.('jira')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--nope-space-md)',
              padding: 'var(--nope-card-padding)',
              width: '100%',
              background: 'transparent',
              border: 'none',
              borderTop: '1px solid var(--nope-border)',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 150ms var(--nope-ease-out-cubic)',
            }}
            onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.background = 'var(--nope-bg-tertiary)')}
            onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.background = 'transparent')}>
            <StatusDot status={jiraConnected ? (selectedJiraProject ? 'green' : 'orange') : 'red'} />
            <span
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--nope-text-primary)',
                fontFamily: 'var(--font-body)',
              }}>
              Jira
            </span>
            <span
              style={{
                marginLeft: 'auto',
                fontSize: 12,
                color: jiraConnected && selectedJiraProject ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)',
                fontFamily: 'var(--font-body)',
              }}>
              {jiraConnected
                ? jiraProjectName
                  ? `${jiraProjectName} (${selectedJiraProject})`
                  : selectedJiraProject || 'No project'
                : 'Not connected'}
            </span>
            <Icon
              name="chevron-down"
              size="xs"
              className="text-text-tertiary flex-none"
              style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}
            />
          </button>
        </SettingsCard>
      </div>
    </div>
  );
}

export type { VideoUploadStatus };
