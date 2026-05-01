import { encodeStreamToMp4 } from './encodeStreamToMp4';
import { transcodeToMp4 } from './transcodeToMp4';
import { useWorkspaceRole } from '../auth/useWorkspaceRole';
import ConnectorRow from '../components/ConnectorRow';
import IssueCard from '../components/IssueCard';
import { THEME_FAMILIES } from '../useTheme';
import { Icon, ToolButton } from '@extension/ui';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { ThemeFamily } from '../useTheme';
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
  baseTheme?: 'auto' | 'dark' | 'light';
  onCycleBaseTheme?: () => void;
  onCycleThemeFamily?: () => void;
  themeFamily?: ThemeFamily;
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

  // Pre-flight check so we can surface the permission error fast. The background worker
  // re-checks before reading cookies and is the authoritative gate.
  const hasPerms = await chrome.permissions.contains({
    permissions: ['cookies'],
  });
  if (!hasPerms) throw new Error('MISSING_PERMISSIONS');

  // Convert blob to ArrayBuffer for message transfer
  const videoArrayBuffer = await blob.arrayBuffer();

  // Send to background service worker which reads GitHub session cookies itself and injects
  // them at the network layer via declarativeNetRequest. Cookies must not flow through
  // message-passing — a caller could otherwise dictate which session authenticates the upload.
  const response = (await chrome.runtime.sendMessage({
    type: 'UPLOAD_VIDEO_ATTACHMENT',
    payload: { repositoryId, fileName: filename, contentType, videoArrayBuffer },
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
          body: 'Screenshots uploaded by Glitches. Do not delete this release.',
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
  baseTheme = 'auto',
  onCycleBaseTheme,
  onCycleThemeFamily,
  themeFamily = 'classic',
  onRecordingComplete,
  onRecordingStateChange,
  onVideoUploadUpdate,
}: HomeViewProps) {
  const workspace = useWorkspaceRole();
  const isClient = workspace?.role === 'client';

  const [activeTool, setActiveTool] = useState<'select' | 'pencil' | 'inspect' | null>(null);
  const [issues, setIssues] = useState<PageIssue[]>([]);
  const [loading, setLoading] = useState(false);
  const [patConnected, setPatConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');

  // JIRA state
  const [jiraConnected, setJiraConnected] = useState(false);
  const [productiveConnected, setProductiveConnected] = useState(false);
  const [productiveUser, setProductiveUser] = useState('');
  const [selectedJiraProject, setSelectedJiraProject] = useState('');
  const [jiraDomain, setJiraDomain] = useState('');

  // Recording state
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState('');
  const [micEnabled, setMicEnabled] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fetchIssuesGenerationRef = useRef(0);
  // `stop()` for whichever recording backend we picked (WebCodecs MP4 or
  // MediaRecorder WebM fallback). Decoupled from MediaRecorder so the stop
  // button doesn't need to know which backend is live.
  const recorderStopRef = useRef<(() => void) | null>(null);
  const recordingStartRef = useRef(0);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Refs for mid-recording mic toggle
  const audioCtxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  // Listener that re-sends ACTIVATE_RECORDING_OVERLAY when the user switches
  // tabs mid-recording — kept in a ref so we can detach it cleanly on stop.
  const recordingOverlayTabListenerRef = useRef<((info: chrome.tabs.TabActiveInfo) => void) | null>(null);

  useEffect(() => {
    onMount?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load settings from storage
  useEffect(() => {
    const refreshStatuses = () => {
      chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (response: { connected: boolean }) => {
        setPatConnected(!!response?.connected);
      });
      chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (response: { connected: boolean }) => {
        setJiraConnected(!!response?.connected);
      });
      chrome.runtime.sendMessage(
        { type: 'CHECK_PRODUCTIVE_STATUS' },
        (response: { connected: boolean; displayName?: string }) => {
          setProductiveConnected(!!response?.connected);
          if (response?.displayName) setProductiveUser(response.displayName);
        },
      );
      chrome.storage.local.get(
        ['githubPatUser', 'selectedJiraProject', 'jiraProjectList', 'jiraDomain', 'productiveUser'],
        result => {
          if (result.githubPatUser) setGithubUsername(result.githubPatUser as string);
          if (result.jiraDomain) setJiraDomain(result.jiraDomain as string);
          if (result.productiveUser) setProductiveUser(result.productiveUser as string);
          if (result.selectedJiraProject) {
            setSelectedJiraProject(result.selectedJiraProject as string);
          }
        },
      );
    };

    refreshStatuses();

    const watchedKeys = [
      'githubPat',
      'githubToken',
      'githubPatUser',
      'jiraToken',
      'jiraDomain',
      'jiraEmail',
      'productiveToken',
      'productiveOrgId',
      'productiveUser',
      'selectedJiraProject',
    ];
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (watchedKeys.some(key => key in changes)) {
        refreshStatuses();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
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

  // Mirror the active-tool / recording state to chrome.storage so the
  // toolbar popup can render the same disabled / Stop-button states. The
  // popup is a separate document and can't read React state directly.
  useEffect(() => {
    chrome.storage.local.set({ panelActiveTool: activeTool });
  }, [activeTool]);

  useEffect(() => {
    if (recording) {
      chrome.storage.local.set({ panelRecording: { startedAt: Date.now() } });
    } else {
      chrome.storage.local.remove('panelRecording');
    }
  }, [recording]);

  // Listen for "stop recording" requests from the popup. The popup writes
  // a timestamp to `panelStopRecordingRequested`; if it's fresh and a
  // recording is in flight, we trigger the same stop the side panel's own
  // Stop button does.
  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !('panelStopRecordingRequested' in changes)) return;
      const ts = changes.panelStopRecordingRequested.newValue;
      if (typeof ts === 'number' && Date.now() - ts < 5_000 && recorderStopRef.current) {
        chrome.storage.local.remove('panelStopRecordingRequested');
        recorderStopRef.current();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // Fetch issues for the current page across every connected tracker.
  // Generation ref drops stale overlapping responses on rapid tab switches.
  const fetchIssues = useCallback(
    async (pageUrlOverride?: string) => {
      const gen = ++fetchIssuesGenerationRef.current;
      setLoading(true);
      try {
        let pageUrl = pageUrlOverride;
        if (!pageUrl) {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          pageUrl = tab?.url;
        }
        if (!pageUrl) {
          return;
        }

        // Fan out to every tracker the user has connected. Each platform is
        // queried in parallel; any individual failure leaves the others'
        // results intact so the panel doesn't go blank when (e.g.) Jira is
        // unreachable.
        const requests: Array<Promise<{ success?: boolean; issues?: PageIssue[]; error?: string } | undefined>> = [];
        if (patConnected) {
          requests.push(chrome.runtime.sendMessage({ type: 'FETCH_PAGE_ISSUES', payload: { pageUrl } }));
        }
        if (jiraConnected) {
          requests.push(chrome.runtime.sendMessage({ type: 'FETCH_PAGE_ISSUES_JIRA', payload: { pageUrl } }));
        }
        if (productiveConnected) {
          requests.push(chrome.runtime.sendMessage({ type: 'FETCH_PAGE_ISSUES_PRODUCTIVE', payload: { pageUrl } }));
        }

        if (requests.length === 0) {
          if (gen === fetchIssuesGenerationRef.current) setIssues([]);
          return;
        }

        const settled = await Promise.allSettled(requests);
        if (gen !== fetchIssuesGenerationRef.current) return;

        const merged: PageIssue[] = [];
        const seen = new Set<string>();
        for (const result of settled) {
          if (result.status !== 'fulfilled') continue;
          const value = result.value;
          if (!value?.success || !Array.isArray(value.issues)) continue;
          for (const issue of value.issues) {
            // Dedupe by canonical URL — defends against the same item being
            // surfaced more than once if a tracker indexes its own backlinks.
            if (issue.html_url && seen.has(issue.html_url)) continue;
            if (issue.html_url) seen.add(issue.html_url);
            merged.push(issue);
          }
        }

        // Sort newest-first so each platform's results interleave cleanly.
        merged.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
        setIssues(merged);
      } catch (err) {
        if (gen === fetchIssuesGenerationRef.current) {
          console.error('[VIR] Failed to fetch page issues:', err);
        }
      } finally {
        if (gen === fetchIssuesGenerationRef.current) {
          setLoading(false);
        }
      }
    },
    [patConnected, jiraConnected, productiveConnected],
  );

  useEffect(() => {
    void fetchIssues();
  }, [fetchIssues]);

  // Re-fetch issues when the active tab URL changes or user switches tabs.
  // SPA-heavy sites (X, Gmail) fire dozens of URL updates per second while
  // the user scrolls or opens a tweet, which would otherwise spam GitHub's
  // search API. Debounce so we only fire after the URL has been stable for
  // ~450ms.
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (pageUrl?: string) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void fetchIssues(pageUrl);
      }, 450);
    };
    const onUpdated = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (!changeInfo.url && changeInfo.status !== 'complete') {
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab?.id !== tabId) {
          return;
        }
        setToolError('');
        setActiveTool(null);
        schedule(changeInfo.url ?? tab.url);
      });
    };
    const onActivated = () => {
      setToolError('');
      setActiveTool(null);
      schedule();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onActivated.addListener(onActivated);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onActivated.removeListener(onActivated);
    };
  }, [fetchIssues]);

  const [toolError, setToolError] = useState('');

  const handleToolClick = useCallback((tool: 'select' | 'pencil' | 'inspect') => {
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
  }, []);

  // The popup hands off tool activation by writing `pendingTool` to storage
  // and opening this panel. We pick that up on mount AND on subsequent
  // writes (popup → already-open side panel) by also listening for storage
  // changes. Without the change listener, a second popup-triggered click
  // after closing the create-issue modal would silently drop on the floor.
  // `handleRecordClickRef` is read indirectly because handleRecordClick is
  // declared further down and depends on too many state values to wrap in
  // a stable useCallback without exploding the dep graph.
  const handleRecordClickRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    const consume = (pending: { tool?: string; ts?: number } | undefined) => {
      if (!pending?.tool || typeof pending.ts !== 'number') return;
      // Stale flags older than 10s shouldn't auto-trigger — they're almost
      // certainly a leftover from a previous session.
      if (Date.now() - pending.ts > 10_000) {
        chrome.storage.local.remove('pendingTool');
        return;
      }
      const t = pending.tool;
      if (t === 'select' || t === 'pencil' || t === 'inspect') {
        chrome.storage.local.remove('pendingTool');
        handleToolClick(t);
        return;
      }
      if (t === 'record') {
        chrome.storage.local.remove('pendingTool');
        // getDisplayMedia needs a user gesture in this document. The popup
        // gesture does not transfer cleanly, but Chrome usually still
        // honours the call when the side panel just opened from a popup
        // click — try anyway and let the inner error handler surface the
        // permission dialog / failure message.
        void handleRecordClickRef.current();
      }
    };

    chrome.storage.local.get('pendingTool', result => {
      consume(result.pendingTool as { tool?: string; ts?: number } | undefined);
    });

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !('pendingTool' in changes)) return;
      consume(changes.pendingTool.newValue as { tool?: string; ts?: number } | undefined);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [handleToolClick]);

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

        // Transcode WebM → MP4 only for the GitHub upload. Jira keeps using
        // the original blob via `videoDataUrl` above, so this can't regress
        // anything Jira-side. The transcoder runs at playback speed, so a
        // 10-second clip adds ~10 seconds before the upload starts. If
        // transcoding isn't possible (older Chrome, unsupported source),
        // we fall through with the original WebM and accept the rubberband.
        let githubBlob = blob;
        let githubMime = mimeType;
        if (!mimeType.includes('mp4')) {
          const transcoded = await transcodeToMp4(blob);
          if (transcoded) {
            githubBlob = transcoded;
            githubMime = 'video/mp4';
            console.log('[VIR] Transcoded WebM → MP4 for GitHub upload:', transcoded.size, 'bytes');
          } else {
            console.warn('[VIR] WebM → MP4 transcode unavailable; uploading original WebM to GitHub.');
          }
        }

        const ext = githubMime.includes('mp4') ? 'mp4' : 'webm';
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `recording-${timestamp}.${ext}`;
        const contentType = githubMime.split(';')[0] || `video/${ext}`;

        console.log('[VIR] Video blob size:', githubBlob.size, 'bytes, type:', githubBlob.type);

        // Try GitHub's user-attachments upload (renders inline in issues)
        // Request optional permissions first — must happen early in the gesture chain
        const hasVideoPerms = await requestVideoUploadPermissions();
        let videoUrl: string | undefined;
        try {
          if (!hasVideoPerms) throw new Error('MISSING_PERMISSIONS');
          videoUrl = await uploadViaUserAttachments(owner, repo, filename, contentType, githubBlob, githubPat);
          console.log('[VIR] Video uploaded via user-attachments:', videoUrl);
        } catch (uploadErr) {
          console.warn('[VIR] User-attachments upload failed, falling back to release assets:', uploadErr);
          // Fall back to release asset upload (download link only)
          videoUrl = await uploadViaReleaseAsset(owner, repo, filename, contentType, githubBlob, githubPat);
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

      recordingStartRef.current = Date.now();

      // Common cleanup — stops capture/audio/mic streams, closes the audio
      // context, clears tab-activation listener and timers. Both stop paths
      // (success / error) call this exactly once.
      const cleanupRecordingResources = () => {
        if (maxDurationTimerRef.current) {
          clearTimeout(maxDurationTimerRef.current);
          maxDurationTimerRef.current = null;
        }
        displayStreamRef.current?.getTracks().forEach(t => t.stop());
        micStreamRef.current?.getTracks().forEach(t => t.stop());
        void audioCtxRef.current?.close();
        displayStreamRef.current = null;
        micStreamRef.current = null;
        micSourceRef.current = null;
        audioCtxRef.current = null;
        destRef.current = null;
        if (recordingOverlayTabListenerRef.current) {
          chrome.tabs.onActivated.removeListener(recordingOverlayTabListenerRef.current);
          recordingOverlayTabListenerRef.current = null;
        }
      };

      // Pick a recording backend. WebCodecs gives us a real MP4 (H.264 + AAC)
      // that plays in every OS video app and that Atlassian's media pipeline
      // can preview. If WebCodecs / H.264 isn't available on this Chrome
      // build (rare), fall back to MediaRecorder WebM/VP9.
      let mimeType: string;
      let recordingHandle: { stop: () => void; result: Promise<Blob> };
      const mp4Attempt = await encodeStreamToMp4(stream, { videoBitrate: 8_000_000 });
      if (!mp4Attempt.unsupported) {
        recordingHandle = mp4Attempt;
        mimeType = 'video/mp4';
      } else {
        const webmType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm;codecs=vp8,opus';
        const recorder = new MediaRecorder(stream, { mimeType: webmType, videoBitsPerSecond: 8_000_000 });
        const chunks: Blob[] = [];
        recorder.ondataavailable = e => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        const result = new Promise<Blob>((resolve, reject) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: webmType }));
          recorder.onerror = () => reject(new Error('Recording failed'));
        });
        recorder.start();
        recordingHandle = {
          stop: () => {
            if (recorder.state === 'recording') recorder.stop();
          },
          result,
        };
        mimeType = webmType;
      }

      recorderStopRef.current = recordingHandle.stop;

      // Resolve / reject of the chosen backend → finalize the side panel
      // (cleanup, dismiss overlays, hand off to upload). The same flow runs
      // whether the user clicked Stop, hit the 60s cap, or used Chrome's
      // "Stop sharing" toolbar.
      void recordingHandle.result.then(
        blob => {
          const durationMs = Date.now() - recordingStartRef.current;
          cleanupRecordingResources();
          setRecording(false);
          onRecordingStateChange?.(false);
          setRecordingSeconds(0);
          chrome.tabs.query({ currentWindow: true }).then(tabs => {
            for (const tab of tabs) {
              if (tab.id != null) {
                chrome.tabs.sendMessage(tab.id, { type: 'STOP_RECORDING_OVERLAY' }).catch(() => {});
              }
            }
          });
          void finishRecording(blob, mimeType, durationMs);
        },
        err => {
          console.error('[VIR] Recording failed:', err);
          cleanupRecordingResources();
          setRecording(false);
          onRecordingStateChange?.(false);
          setRecordingError(err instanceof Error ? err.message : 'Recording failed');
        },
      );

      // If user stops sharing via Chrome's "Stop sharing" toolbar
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        recordingHandle.stop();
      });

      setRecording(true);
      onRecordingStateChange?.(true);

      // Broadcast the recording overlay to every http(s) tab in the current
      // window so the toolbar shows up regardless of which tab the user lands
      // on. (Previously we only messaged the tab that was active when the
      // share-picker closed — if the user shared a different tab, or the
      // active tab was a chrome:// page without content scripts, the overlay
      // never appeared.) The content-UI handler is idempotent so re-deliveries
      // are safe.
      const broadcastTabs = await chrome.tabs.query({ currentWindow: true });
      for (const tab of broadcastTabs) {
        if (tab.id != null && tab.url && /^https?:\/\//.test(tab.url)) {
          chrome.tabs.sendMessage(tab.id, { type: 'ACTIVATE_RECORDING_OVERLAY' }).catch(() => {});
        }
      }
      // Re-send when the user activates a different tab during recording so
      // tabs they switch to get the overlay too. Removed in the stop path.
      const tabActivatedListener = (info: chrome.tabs.TabActiveInfo) => {
        chrome.tabs.sendMessage(info.tabId, { type: 'ACTIVATE_RECORDING_OVERLAY' }).catch(() => {});
      };
      chrome.tabs.onActivated.addListener(tabActivatedListener);
      recordingOverlayTabListenerRef.current = tabActivatedListener;

      // Auto-stop after 60 seconds
      maxDurationTimerRef.current = setTimeout(() => {
        recorderStopRef.current?.();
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
    recorderStopRef.current?.();
  };

  // Keep the popup-handoff ref pointed at the latest closure so the
  // pendingTool effect always invokes the current implementation.
  handleRecordClickRef.current = handleRecordClick;

  return (
    <main className="sidepanel-view home-view">
      <div className="sidepanel-view-content sidepanel-view-content--with-footer">
        <header className="home-header">
          <div>
            <h1 className="home-title">Visual Issues</h1>
            <p className="home-subtitle">Capture and report visual bugs</p>
          </div>
          <div className="home-header-actions">
            <button
              className="home-settings-btn icon-btn"
              onClick={onCycleThemeFamily}
              title={`${THEME_FAMILIES.find(f => f.value === themeFamily)?.label ?? 'Classic'} · click to cycle`}
              style={{ color: 'var(--nope-accent)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M19.25 12.75V3.75C19.25 3.19772 18.8023 2.75 18.25 2.75H11.5L10 4.75L8.5 2.75H5.75C5.19772 2.75 4.75 3.19771 4.75 3.75V12.75C4.75 13.3023 5.19772 13.75 5.75 13.75H9.75L9.42705 18.7557C9.33117 20.2419 10.5107 21.5 12 21.5C13.4893 21.5 14.6688 20.2419 14.5729 18.7557L14.25 13.75H18.25C18.8023 13.75 19.25 13.3023 19.25 12.75Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M4.75 10.25H19.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              className="home-settings-btn icon-btn"
              onClick={onCycleBaseTheme}
              title={`Mode: ${baseTheme} (click to cycle)`}
              style={{ color: 'var(--nope-accent)' }}>
              {baseTheme === 'dark' ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M18.25 15.749C14.316 15.749 11.126 12.388 11.126 8.249C11.126 6.464 11.726 4.824 12.728 3.5C8.124 3.842 4.5 7.67 4.5 12.324C4.5 17.192 8.396 21.124 13.22 21.124C16.543 21.124 19.432 19.282 20.994 16.568C20.148 16.225 19.224 15.749 18.25 15.749Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : baseTheme === 'light' ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="5.25" stroke="currentColor" strokeWidth="1.5" />
                  <path
                    d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
                  <path
                    d="M12 8C14.2091 8 16 9.79086 16 12C16 14.2091 14.2091 16 12 16V21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3V8ZM12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16V8Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>
            <button
              className="home-settings-btn icon-btn"
              onClick={() => onOpenSettings()}
              title="Settings"
              style={{ color: 'var(--nope-accent)' }}>
              <Icon name="settings" size="sm" />
            </button>
          </div>
        </header>

        <section className="sidepanel-card" aria-label="Actions">
          <header className="card-header">
            <span className="card-header-title">Actions</span>
          </header>
          <div className="card-section">
            <div className="home-tools-grid">
              <ToolButton
                icon="select"
                label="Select"
                active={activeTool === 'select'}
                disabled={recording || (activeTool !== null && activeTool !== 'select')}
                onClick={() => handleToolClick('select')}
              />
              <ToolButton
                icon="pencil"
                label="Draw"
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
                <button onClick={handleStopRecording} className="home-stop-recording-btn">
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                    <rect width="10" height="10" rx="2" fill="currentColor" />
                  </svg>
                  <span>Stop</span>
                  <time className="home-recording-time">{formatTime(recordingSeconds)}</time>
                </button>
              )}
            </div>

            <button
              type="button"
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
              className={`home-mic-toggle ${micEnabled ? 'home-mic-toggle--enabled' : ''}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

            {toolError && <p className="home-inline-error">{toolError}</p>}
            {recordingError && <p className="home-inline-error">{recordingError}</p>}
          </div>
        </section>

        <section className="sidepanel-card" aria-label="Page Issues">
          <header className="card-header">
            <span className="card-header-title">Page Issues</span>
            <span className="home-issues-count-badge" aria-label={`${issues.length} issues`}>
              {issues.length}
            </span>
          </header>
          <div className="card-section">
            {loading && <p className="home-empty-text">Loading...</p>}
            {!loading && issues.length === 0 && <p className="home-empty-text">No issues found for this page.</p>}
            {!loading && issues.length > 0 && (
              <div className="home-issues-list" role="list">
                {issues.map(issue => (
                  <IssueCard
                    key={`${issue.platform ?? 'github'}:${issue.key ?? issue.number}:${issue.html_url}`}
                    issue={issue}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {(() => {
          // Only surface connectors the user has actually wired up. Hidden
          // rows still live in Settings — the home view stays focused on
          // what's actively in play. The whole card collapses if nothing is
          // connected so the empty state never appears here.
          const showGithub = !isClient && patConnected;
          const showJira = jiraConnected;
          const showProductive = !isClient && productiveConnected;
          if (!showGithub && !showJira && !showProductive) return null;

          // First visible row gets no top border (the header already has
          // border-bottom). Subsequent rows opt in to borderTop.
          let firstShown = true;
          const rowBorder = () => {
            if (firstShown) {
              firstShown = false;
              return false;
            }
            return true;
          };

          return (
            <section className="sidepanel-connectors-card" aria-label="Connectors">
              <header className="card-header">
                <span className="card-header-title">Connectors</span>
                <button
                  type="button"
                  onClick={() => onOpenSettings?.()}
                  className="card-header-status text-accent cursor-pointer hover:underline"
                  title="Manage connectors in Settings">
                  Settings
                </button>
              </header>

              {showGithub && (
                <ConnectorRow
                  name="GitHub"
                  dotTone="green"
                  statusTone="secondary"
                  chevronDirection="right"
                  borderTop={rowBorder()}
                  status={githubUsername ? `@${githubUsername}` : 'Connected'}
                  onClick={() => onOpenSettings?.('token')}
                />
              )}

              {showJira && (
                <ConnectorRow
                  name="Jira"
                  dotTone={selectedJiraProject ? 'green' : 'orange'}
                  statusTone="secondary"
                  chevronDirection="right"
                  borderTop={rowBorder()}
                  status={jiraDomain || 'Connected'}
                  onClick={() => onOpenSettings?.('jira')}
                />
              )}

              {showProductive && (
                <ConnectorRow
                  name="Productive"
                  dotTone="green"
                  statusTone="secondary"
                  chevronDirection="right"
                  borderTop={rowBorder()}
                  status={productiveUser || 'Connected'}
                  onClick={() => onOpenSettings?.('productive')}
                />
              )}
            </section>
          );
        })()}
      </div>
    </main>
  );
}

export type { VideoUploadStatus };
