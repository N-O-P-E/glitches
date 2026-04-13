import AssigneeSelect from '../components/AssigneeSelect';
import JiraEpicSelect from '../components/JiraEpicSelect';
import JiraProjectSelect from '../components/JiraProjectSelect';
import LabelSelect from '../components/LabelSelect';
import PlatformTabs from '../components/PlatformTabs';
import SearchableSelect from '../components/SearchableSelect';
import { DotGridBackground } from '@extension/ui';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { VideoUploadStatus } from './HomeView';
// Platform type kept for reference but multi-select booleans are used instead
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

type RecordingData = RecordingCompleteMessage['payload'] & { videoDataUrl?: string };

interface CreateIssueViewProps {
  captureData: CaptureData | null;
  browserMetadata: BrowserMetadata | null;
  recordingData?: RecordingData | null;
  videoUploadStatus?: VideoUploadStatus | null;
  onBack: () => void;
  onSuccess: () => void;
  onDismissOverlay?: () => void;
  onOpenWizard?: (chapter: 1 | 2) => void;
  githubConnected?: boolean;
  jiraConnected?: boolean;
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
  onDismissOverlay,
  onOpenWizard,
  githubConnected,
  jiraConnected,
}: CreateIssueViewProps) {
  const [description, setDescription] = useState('');
  const [jiraTitle, setJiraTitle] = useState('');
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

  // Platform multi-select state (both can be active simultaneously)
  const [githubSelected, setGithubSelected] = useState(!!githubConnected);
  const [jiraSelected, setJiraSelected] = useState(!!jiraConnected);
  const [selectedJiraProject, setSelectedJiraProject] = useState('');
  const [selectedJiraEpic, setSelectedJiraEpic] = useState('');
  const [jiraIssueTypes, setJiraIssueTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedIssueType, setSelectedIssueType] = useState('');
  const [jiraAssignees, setJiraAssignees] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [selectedJiraAssignee, setSelectedJiraAssignee] = useState('');
  const [jiraPriorities, setJiraPriorities] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedJiraPriority, setSelectedJiraPriority] = useState('');

  const [liveBrowserMetadata, setLiveBrowserMetadata] = useState<BrowserMetadata | null>(browserMetadata);

  // Submit result state
  const [successUrl, setSuccessUrl] = useState('');
  const [autoFixResult, setAutoFixResult] = useState<string | null>(null);
  const [autoFixError, setAutoFixError] = useState<string | null>(null);

  // Request browser metadata from content script if not already available (e.g. recording flow)
  useEffect(() => {
    if (!liveBrowserMetadata) {
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab?.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'GET_BROWSER_METADATA' }).catch(() => {});
        }
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    chrome.storage.local.get(['selectedRepo', 'selectedBranch', 'repoList']).then(result => {
      if (result.selectedRepo) setSelectedRepo(result.selectedRepo as string);
      if (result.selectedBranch) setSelectedBranch(result.selectedBranch as string);
      if (result.repoList && (result.repoList as string[]).length > 0) {
        setRepos(result.repoList as string[]);
      } else if (githubConnected) {
        // repoList empty but GitHub connected — fetch all repos as fallback
        chrome.runtime
          .sendMessage({ type: 'FETCH_REPOS' })
          .then((res: { success?: boolean; repos?: Array<{ full_name: string }> }) => {
            if (res?.success && res.repos) {
              const repoNames = res.repos.map(r => r.full_name);
              setRepos(repoNames);
            }
          });
      }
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

  // Load JIRA defaults on mount
  useEffect(() => {
    chrome.storage.local.get(['selectedJiraProject'], result => {
      if (result.selectedJiraProject) setSelectedJiraProject(result.selectedJiraProject as string);
    });
  }, []);

  // Fetch JIRA issue types when project changes
  useEffect(() => {
    if (!selectedJiraProject) return;
    chrome.runtime.sendMessage(
      { type: 'FETCH_JIRA_ISSUE_TYPES', payload: { projectKey: selectedJiraProject } },
      (res: { success?: boolean; issueTypes?: Array<{ id: string; name: string }> } | undefined) => {
        if (res?.success && res.issueTypes) {
          setJiraIssueTypes(res.issueTypes);
          const bugType = res.issueTypes.find((t: { name: string }) => t.name.toLowerCase() === 'bug');
          setSelectedIssueType(bugType?.id || res.issueTypes[0]?.id || '');
        }
      },
    );
  }, [selectedJiraProject]);

  // Fetch JIRA assignees when project changes
  useEffect(() => {
    if (!selectedJiraProject) return;
    chrome.runtime.sendMessage(
      { type: 'FETCH_JIRA_ASSIGNEES', payload: { projectKey: selectedJiraProject } },
      (res: { success?: boolean; assignees?: Array<{ accountId: string; displayName: string }> } | undefined) => {
        if (res?.success && res.assignees) {
          setJiraAssignees(res.assignees);
        }
      },
    );
  }, [selectedJiraProject]);

  // Fetch JIRA priorities on mount
  // Fetch project-specific priorities via createmeta v3 (needs project + issue type)
  useEffect(() => {
    if (!selectedJiraProject || !selectedIssueType) return;
    const fetchPriorities = async () => {
      try {
        const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
          'jiraDomain',
          'jiraEmail',
          'jiraToken',
        ]);
        if (!jiraDomain || !jiraEmail || !jiraToken) return;

        const auth = btoa(`${jiraEmail}:${jiraToken}`);
        const headers = { Authorization: `Basic ${auth}`, Accept: 'application/json' };
        const baseUrl = `https://${jiraDomain}`;

        // Use createmeta v3 — response.fields is an ARRAY of field objects with fieldId
        const metaRes = await fetch(
          `${baseUrl}/rest/api/3/issue/createmeta/${selectedJiraProject}/issuetypes/${selectedIssueType}`,
          { headers },
        );
        if (metaRes.ok) {
          const metaData = await metaRes.json();
          const fieldsArray: Array<{ fieldId?: string; allowedValues?: Array<{ id: string; name: string }> }> =
            metaData.fields ?? metaData.values ?? [];
          const priorityField = Array.isArray(fieldsArray)
            ? fieldsArray.find(f => f.fieldId === 'priority')
            : undefined;

          if (priorityField?.allowedValues?.length) {
            setJiraPriorities(priorityField.allowedValues.map(p => ({ id: p.id, name: p.name })));
            setSelectedJiraPriority('');
            return;
          }
        }

        // Fallback: global priorities
        const globalRes = await fetch(`${baseUrl}/rest/api/3/priority`, { headers });
        if (globalRes.ok) {
          const data = await globalRes.json();
          setJiraPriorities(data.map((p: { id: string; name: string }) => ({ id: p.id, name: p.name })));
          setSelectedJiraPriority('');
        }
      } catch (err) {
        console.error('[VIR] Priority fetch error:', err);
      }
    };
    void fetchPriorities();
  }, [selectedJiraProject, selectedIssueType]);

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
    if (submitting) return;
    if (githubSelected && !selectedRepo) return;
    if (jiraSelected && !selectedJiraProject) return;
    if (!githubSelected && !jiraSelected) return;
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

      // Build promises for each selected platform
      const promises: Promise<{
        platform: 'github' | 'jira';
        success: boolean;
        url?: string;
        error?: string;
        autoFixResult?: string;
        autoFixError?: string;
      }>[] = [];

      if (githubSelected) {
        const ghPromise = (async () => {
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
          })) as {
            success: boolean;
            issueUrl?: string;
            error?: string;
            autoFixResult?: string;
            autoFixError?: string;
          };
          return {
            platform: 'github' as const,
            success: !!response?.success,
            url: response?.issueUrl,
            error: response?.error,
            autoFixResult: response?.autoFixResult,
            autoFixError: response?.autoFixError,
          };
        })();
        promises.push(ghPromise);
      }

      if (jiraSelected) {
        const jiraPromise = new Promise<{
          platform: 'jira';
          success: boolean;
          url?: string;
          error?: string;
        }>(resolve => {
          chrome.runtime.sendMessage(
            {
              type: 'CREATE_JIRA_ISSUE',
              payload: {
                projectKey: selectedJiraProject,
                issueTypeId: selectedIssueType,
                epicKey: selectedJiraEpic || undefined,
                assigneeAccountId: selectedJiraAssignee || undefined,
                priorityId: selectedJiraPriority || undefined,
                summary: jiraTitle || description.slice(0, 80),
                description,
                screenshotDataUrl: data.screenshotDataUrl,
                annotatedScreenshotDataUrl: data.annotatedScreenshotDataUrl,
                region: data.region,
                pageUrl: data.pageUrl,
                viewportWidth: data.viewportWidth,
                viewportHeight: data.viewportHeight,
                htmlSnippet: data.htmlSnippet,
                browserMetadata: liveBrowserMetadata ?? undefined,
                videoUrl: recordingData?.videoUrl,
                videoDataUrl: recordingData?.videoDataUrl,
                videoDurationMs: recordingData?.durationMs,
              },
            },
            (res: { success?: boolean; issueUrl?: string; issueKey?: string; error?: string }) => {
              resolve({
                platform: 'jira',
                success: !!res?.success,
                url: res?.issueUrl,
                error: res?.error,
              });
            },
          );
        });
        promises.push(jiraPromise);
      }

      // Run all platform submissions in parallel
      const results = await Promise.allSettled(promises);
      const errors: string[] = [];
      let finalUrl = '';

      for (const result of results) {
        if (result.status === 'fulfilled') {
          const r = result.value;
          if (r.success && r.url) {
            // Prefer GitHub URL, but take whatever succeeds
            if (!finalUrl || r.platform === 'github') finalUrl = r.url;
          } else if (!r.success) {
            errors.push(r.error || `Failed to create ${r.platform === 'jira' ? 'JIRA ticket' : 'GitHub issue'}`);
          }
          // Handle auto-fix results from GitHub
          if (r.platform === 'github' && r.autoFixResult) {
            setAutoFixResult(r.autoFixResult);
            if (r.autoFixError) {
              setAutoFixError(r.autoFixError);
              console.error('[VIR] Auto-fix error:', r.autoFixError);
            }
          }
        } else {
          errors.push(result.reason instanceof Error ? result.reason.message : 'Unknown error');
        }
      }

      if (finalUrl) {
        setSuccessUrl(finalUrl);
        // Dismiss the overlay on the page — suppress the TOOL_SWITCHED reset in SidePanel
        onDismissOverlay?.();
      }
      if (errors.length > 0 && !finalUrl) {
        setError(errors.join('; '));
        setSubmitting(false);
      } else if (errors.length > 0 && finalUrl) {
        // Partial success — still show success but log the error
        console.warn('[VIR] Partial submit errors:', errors);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create issue');
      setSubmitting(false);
    }
  }, [
    submitting,
    githubSelected,
    jiraSelected,
    selectedRepo,
    description,
    jiraTitle,
    selectedLabels,
    selectedAssignee,
    selectedBranch,
    autoFixChecked,
    autoFixAvailable,
    recordingData,
    selectedJiraProject,
    selectedIssueType,
    selectedJiraEpic,
    selectedJiraAssignee,
    liveBrowserMetadata,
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

  if (successUrl !== undefined && successUrl !== '') {
    return (
      <div
        style={{
          flex: 1,
          minHeight: 'calc(100vh - 60px)',
          background: colors.bgPrimary,
          color: colors.textPrimary,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '40px 32px',
          textAlign: 'center',
        }}>
        {/* Icon */}
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 16,
            background: 'var(--accent-10)',
            border: '1px solid var(--accent-20)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20,
          }}>
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ color: 'var(--accent-subtle)' }}>
            <path
              d="M10.7998 14.0147L8.78539 13.4853L8.28179 11.8971L6.77099 11.3676L6.53209 10.3631C6.37692 9.71056 5.79399 9.25 5.12329 9.25C4.4703 9.25 3.9 9.68951 3.83879 10.3396C3.7639 11.1349 3.7654 12.2732 4.13328 13.4372C4.85399 15.7174 7.73342 18.25 7.73342 18.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M9.41183 21.2998H17.8574C23.1531 14.1426 19.3131 0.0716867 9.73622 3.26372L10.6287 5.39186L10.233 6.69549L11.399 7.65333L10.9023 9.67504L11.8958 11.1912L11.399 14.7292L7.75 18.1078C7.75 20.236 9.41183 21.2998 9.41183 21.2998Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M6.89045 3.53518L6.40769 2.28C6.34281 2.11131 6.18074 2 6 2C5.81926 2 5.65719 2.11131 5.59231 2.28L5.10955 3.53518C5.00797 3.79927 4.79927 4.00797 4.53518 4.10955L3.28 4.59231C3.11131 4.65719 3 4.81926 3 5C3 5.18074 3.11131 5.34281 3.28 5.40769L4.53518 5.89045C4.79927 5.99203 5.00797 6.20073 5.10955 6.46482L5.59231 7.72C5.65719 7.88869 5.81926 8 6 8C6.18074 8 6.34281 7.88869 6.40769 7.72L6.89045 6.46482C6.99203 6.20073 7.20073 5.99203 7.46482 5.89045L8.72 5.40769C8.88869 5.34281 9 5.18074 9 5C9 4.81926 8.88869 4.65719 8.72 4.59231L7.46482 4.10955C7.20073 4.00797 6.99203 3.79927 6.89045 3.53518Z"
              fill="currentColor"
            />
          </svg>
        </div>

        {/* Title */}
        <h2
          style={{
            fontSize: 22,
            margin: '0 0 8px',
            color: colors.textPrimary,
          }}>
          Issue reported
        </h2>

        {/* Subtitle — context-aware based on auto-fix result */}
        <p
          style={{
            fontSize: 13,
            color: 'var(--text-secondary)',
            margin: '0 0 24px',
            lineHeight: 1.5,
            maxWidth: 280,
          }}>
          {autoFixResult === 'triggered'
            ? 'Claude Code is analyzing the issue and will open a PR with the fix.'
            : autoFixResult === 'no-workflow'
              ? 'Issue labeled for auto-fix, but the workflow file is missing. Add it via Settings to enable Claude Code.'
              : autoFixResult === 'failed'
                ? `Auto-fix setup failed${autoFixError ? `: ${autoFixError}` : '.'}`
                : 'Now use your favorite claw to fix this issue properly.'}
        </p>

        {/* View on GitHub button */}
        <a
          href={successUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onSuccess()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            background: 'var(--accent-gradient)',
            color: 'var(--text-on-accent)',
            borderRadius: 10,
            fontSize: 14,
            fontWeight: 600,
            textDecoration: 'none',
            transition: 'all 0.15s',
            boxShadow: '0 4px 16px var(--accent-15)',
          }}>
          {successUrl.includes('atlassian') ? 'View in Jira' : 'View on GitHub'}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M9.75027 5.52371L10.7168 4.55722C13.1264 2.14759 17.0332 2.14759 19.4428 4.55722C21.8524 6.96684 21.8524 10.8736 19.4428 13.2832L18.4742 14.2519M5.52886 9.74513L4.55722 10.7168C2.14759 13.1264 2.1476 17.0332 4.55722 19.4428C6.96684 21.8524 10.8736 21.8524 13.2832 19.4428L14.2478 18.4782M9.5 14.5L14.5 9.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </a>

        {/* Back link */}
        <button
          onClick={onSuccess}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            fontSize: 12,
            cursor: 'pointer',
            marginTop: 16,
            padding: 0,
            transition: 'all 0.15s',
          }}>
          Report another issue
        </button>
        {autoFixResult === 'no-workflow' && (
          <button
            onClick={() => onOpenWizard?.(2)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-link)',
              fontSize: 12,
              cursor: 'pointer',
              marginTop: 8,
              textDecoration: 'underline',
            }}>
            Complete Claude Code setup
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      {/* Header */}
      <div
        className="relative z-[1]"
        style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={onBack}
          className="icon-btn"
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
          }}
          aria-label="Back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M19.25 12H4.75M11 5.75L4.75 12L11 18.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h1
          style={{
            margin: 0,
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: '-0.03em',
            lineHeight: 1.25,
            color: 'var(--nope-text-primary)',
          }}>
          Create Issue
        </h1>
      </div>

      <div
        className="relative z-[1]"
        style={{ padding: '16px 20px 80px', display: 'flex', flexDirection: 'column', gap: 'var(--nope-space-lg)' }}>
        {/* Platform tabs */}
        {(githubConnected || jiraConnected) && (
          <PlatformTabs
            githubSelected={githubSelected}
            jiraSelected={jiraSelected}
            onToggleGithub={() => {
              if (githubSelected && !jiraSelected) return;
              setGithubSelected(prev => !prev);
            }}
            onToggleJira={() => {
              if (jiraSelected && !githubSelected) return;
              setJiraSelected(prev => !prev);
            }}
            githubConnected={!!githubConnected}
            jiraConnected={!!jiraConnected}
          />
        )}

        {/* Form card */}
        <div
          style={{
            background: 'var(--nope-bg-secondary)',
            borderRadius: 'var(--nope-radius-2xl)',
            border: '1px solid var(--nope-border)',
            overflow: 'hidden',
          }}>
          {/* Video upload status */}
          {videoUploadStatus && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                margin: '16px 16px 0',
                borderRadius: 'var(--nope-radius-md)',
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

          {/* GitHub section heading */}
          {githubSelected && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderBottom: '1px solid var(--nope-border)',
                fontFamily: 'var(--nope-font-sans)',
              }}>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="currentColor"
                style={{ color: 'var(--nope-text-tertiary)', flexShrink: 0 }}>
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--nope-text-primary)' }}>GitHub</span>
            </div>
          )}

          {/* GitHub: Repo + Branch selectors */}
          {githubSelected && (
            <div style={{ display: 'flex', gap: 8, padding: '12px 16px' }}>
              {/* Repo selector — SearchableSelect to avoid native select white-bg issue */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <SearchableSelect
                  label="Repository"
                  value={selectedRepo}
                  onChange={repo => {
                    setSelectedRepo(repo);
                    setSelectedBranch('');
                    setBranches([]);
                    chrome.storage.local.set({ selectedRepo: repo, selectedBranch: '' });
                  }}
                  options={repos.map(r => ({ value: r, label: r.split('/')[1] ?? r }))}
                  placeholder="Select repo..."
                />
              </div>

              {/* Branch selector — always reserve space while loading, hide when only 1 branch */}
              {selectedRepo && (branchesLoading || branches.length > 1) && (
                <div style={{ flex: '0 0 auto', minWidth: 90, maxWidth: 130 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      color: 'var(--nope-text-tertiary)',
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase' as const,
                      marginBottom: 6,
                      display: 'block',
                      fontFamily: 'var(--nope-font-sans)',
                    }}>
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
                        backgroundColor: branchesLoading ? 'transparent' : 'var(--nope-input-bg)',
                        border: '1px solid var(--nope-input-border)',
                        borderRadius: 'var(--nope-radius-md)',
                        padding: '8px 10px',
                        color: branchesLoading ? 'transparent' : 'var(--nope-text-primary)',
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
          )}

          {/* Labels & Assignee — GitHub only */}
          {githubSelected && selectedRepo && (
            <div style={{ display: 'flex', gap: 10, padding: '12px 16px', borderTop: '1px solid var(--nope-border)' }}>
              <LabelSelect repo={selectedRepo} selected={selectedLabels} onChange={setSelectedLabels} />
              <AssigneeSelect repo={selectedRepo} selected={selectedAssignee} onChange={setSelectedAssignee} />
            </div>
          )}

          {/* JIRA section heading */}
          {jiraSelected && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderTop: githubSelected ? '1px solid var(--nope-border)' : undefined,
                borderBottom: '1px solid var(--nope-border)',
                fontFamily: 'var(--nope-font-sans)',
              }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="#2684FF" style={{ flexShrink: 0 }}>
                <path d="M11.571 11.513H0a5.218 5.218 0 005.232 5.215h2.13v2.057A5.215 5.215 0 0012.575 24V12.518a1.005 1.005 0 00-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 005.215 5.214h2.129v2.058a5.218 5.218 0 005.215 5.214V6.758a1.001 1.001 0 00-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 005.215 5.215h2.129v2.057A5.215 5.215 0 0024.013 12.487V1.005A1.005 1.005 0 0023.013 0z" />
              </svg>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--nope-text-primary)' }}>Jira</span>
            </div>
          )}

          {/* JIRA: Project, Type, Epic, Assignee selectors */}
          {jiraSelected && (
            <>
              <div style={{ display: 'flex', gap: 8, padding: '12px 16px', overflow: 'visible', position: 'relative' }}>
                <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
                  <JiraProjectSelect
                    selected={selectedJiraProject}
                    onChange={key => {
                      setSelectedJiraProject(key);
                      setSelectedJiraEpic('');
                      chrome.storage.local.set({ selectedJiraProject: key });
                    }}
                  />
                </div>
                <div style={{ flex: '0 0 auto', minWidth: 100 }}>
                  <SearchableSelect
                    label="Type"
                    value={selectedIssueType}
                    onChange={setSelectedIssueType}
                    options={jiraIssueTypes.map(t => ({ value: t.id, label: t.name }))}
                    placeholder="Type"
                  />
                </div>
              </div>
              {selectedJiraProject && (
                <div style={{ padding: '12px 16px', borderTop: '1px solid var(--nope-border)' }}>
                  <JiraEpicSelect
                    projectKey={selectedJiraProject}
                    selected={selectedJiraEpic}
                    onChange={setSelectedJiraEpic}
                  />
                </div>
              )}
              {selectedJiraProject && (
                <div
                  style={{
                    padding: '12px 16px',
                    borderTop: '1px solid var(--nope-border)',
                    display: 'flex',
                    gap: 8,
                  }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <SearchableSelect
                      label="Assignee"
                      value={selectedJiraAssignee}
                      onChange={setSelectedJiraAssignee}
                      options={[
                        { value: '', label: 'Unassigned' },
                        ...jiraAssignees.map(a => ({ value: a.accountId, label: a.displayName })),
                      ]}
                      placeholder="Unassigned"
                    />
                  </div>
                  <div style={{ flex: '0 0 auto', minWidth: 100 }}>
                    <SearchableSelect
                      label="Priority"
                      value={selectedJiraPriority}
                      onChange={setSelectedJiraPriority}
                      options={jiraPriorities.map(p => ({ value: p.id, label: p.name }))}
                      placeholder="Default"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* JIRA Title */}
          {jiraSelected && (
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--nope-border)' }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: 'var(--nope-text-tertiary)',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase' as const,
                  marginBottom: 6,
                  display: 'block',
                  fontFamily: 'var(--nope-font-sans)',
                }}>
                Title
              </span>
              <input
                type="text"
                placeholder="Issue title..."
                value={jiraTitle}
                onChange={e => setJiraTitle(e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--nope-input-bg)',
                  border: '1px solid var(--nope-input-border)',
                  borderRadius: 'var(--nope-radius-md)',
                  padding: '12px 14px',
                  color: 'var(--nope-text-primary)',
                  fontSize: 14,
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'all 0.15s',
                }}
              />
            </div>
          )}

          {/* Description */}
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--nope-border)' }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: 'var(--nope-text-tertiary)',
                letterSpacing: '0.05em',
                textTransform: 'uppercase' as const,
                marginBottom: 6,
                display: 'block',
                fontFamily: 'var(--nope-font-sans)',
              }}>
              Description
            </span>
            <textarea
              placeholder="Describe the issue..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              style={{
                width: '100%',
                minHeight: 100,
                background: 'var(--nope-input-bg)',
                border: '1px solid var(--nope-input-border)',
                borderRadius: 'var(--nope-radius-md)',
                padding: '12px 14px',
                color: 'var(--nope-text-primary)',
                fontSize: 14,
                outline: 'none',
                resize: 'vertical',
                boxSizing: 'border-box',
                transition: 'all 0.15s',
              }}
            />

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
          </div>
          {/* /Description card-section */}

          {/* Browser & Environment info */}
          {liveBrowserMetadata && (
            <>
              <div style={{ padding: '12px 16px', borderTop: '1px solid var(--nope-border)' }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: 'var(--nope-text-tertiary)',
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase' as const,
                    marginTop: 14,
                    marginBottom: 6,
                    display: 'block',
                    fontFamily: 'var(--nope-font-sans)',
                  }}>
                  Environment
                </span>
                <div
                  style={{
                    padding: '10px 12px',
                    background: 'var(--nope-input-bg)',
                    border: '1px solid var(--nope-input-border)',
                    borderRadius: 'var(--nope-radius-md)',
                    fontSize: 11,
                    color: colors.textSecondary,
                    lineHeight: 1.7,
                  }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        background: 'var(--nope-border)',
                        padding: '2px 6px',
                        borderRadius: 'var(--nope-radius-sm)',
                      }}>
                      {liveBrowserMetadata.browser.name} {liveBrowserMetadata.browser.version}
                    </span>
                    <span
                      style={{
                        background: 'var(--nope-border)',
                        padding: '2px 6px',
                        borderRadius: 'var(--nope-radius-sm)',
                      }}>
                      {liveBrowserMetadata.os.name} {liveBrowserMetadata.os.version}
                    </span>
                    <span
                      style={{
                        background: 'var(--nope-border)',
                        padding: '2px 6px',
                        borderRadius: 'var(--nope-radius-sm)',
                      }}>
                      {liveBrowserMetadata.device.screenWidth}×{liveBrowserMetadata.device.screenHeight} @
                      {liveBrowserMetadata.device.pixelRatio}x
                    </span>
                    <span
                      style={{
                        background: 'var(--nope-border)',
                        padding: '2px 6px',
                        borderRadius: 'var(--nope-radius-sm)',
                      }}>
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
                          background: 'var(--nope-accent-10)',
                          color: 'var(--nope-accent)',
                          padding: '2px 6px',
                          borderRadius: 'var(--nope-radius-sm)',
                        }}>
                        {liveBrowserMetadata.shopify.storeName}
                      </span>
                      <span
                        style={{
                          background: 'var(--nope-accent-10)',
                          color: 'var(--nope-accent)',
                          padding: '2px 6px',
                          borderRadius: 'var(--nope-radius-sm)',
                        }}>
                        {liveBrowserMetadata.shopify.environment}
                      </span>
                      {liveBrowserMetadata.shopify.template && (
                        <span
                          style={{
                            background: 'var(--nope-accent-10)',
                            color: 'var(--nope-accent)',
                            padding: '2px 6px',
                            borderRadius: 'var(--nope-radius-sm)',
                          }}>
                          {liveBrowserMetadata.shopify.template}
                        </span>
                      )}
                      {liveBrowserMetadata.shopify.themeName && (
                        <span
                          style={{
                            background: 'var(--nope-accent-10)',
                            color: 'var(--nope-accent)',
                            padding: '2px 6px',
                            borderRadius: 'var(--nope-radius-sm)',
                          }}>
                          {liveBrowserMetadata.shopify.themeName}
                        </span>
                      )}
                      {liveBrowserMetadata.shopify.themeId && (
                        <span
                          style={{
                            background: 'var(--nope-border)',
                            padding: '2px 6px',
                            borderRadius: 'var(--nope-radius-sm)',
                          }}>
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
              </div>
              {/* /Environment section */}
            </>
          )}
        </div>
        {/* /Form card */}

        {/* Submit button */}
        {(() => {
          const isDisabled =
            submitting ||
            (!githubSelected && !jiraSelected) ||
            (githubSelected && !selectedRepo) ||
            (jiraSelected && !selectedJiraProject);
          return (
            <button
              onClick={() => void handleSubmit()}
              disabled={isDisabled}
              style={{
                width: '100%',
                marginTop: 16,
                background: isDisabled ? 'var(--nope-accent-25)' : 'var(--nope-accent)',
                border: 'none',
                borderRadius: 'var(--nope-radius-lg)',
                padding: '14px',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                textAlign: 'center' as const,
                fontFamily: 'var(--nope-font-sans)',
                transition: 'opacity 150ms var(--nope-ease-out-cubic)',
                opacity: isDisabled ? 0.4 : 1,
              }}>
              {submitting ? (
                'Submitting...'
              ) : (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  Submit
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
          );
        })()}

        {/* Auto-fix toggle — GitHub only, only show when repo has both secret AND workflow set up */}
        {githubSelected && autoFixAvailable && repoHasSecret === true && repoHasWorkflow === true && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--nope-space-md)',
              background: 'var(--nope-bg-secondary)',
              borderRadius: 'var(--nope-radius-2xl)',
              border: '1px solid var(--nope-border)',
              padding: 'var(--nope-card-padding)',
              cursor: 'pointer',
            }}
            role="switch"
            aria-checked={autoFixChecked}
            tabIndex={0}
            onClick={() => setAutoFixChecked(v => !v)}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setAutoFixChecked(v => !v)}>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  color: 'var(--nope-text-primary)',
                  fontFamily: 'var(--nope-font-sans)',
                  letterSpacing: '-0.01em',
                }}>
                Auto-fix with Claude Code
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--nope-text-tertiary)',
                  marginTop: 2,
                  fontFamily: 'var(--nope-font-sans)',
                  lineHeight: 1.4,
                }}>
                Claude Code will analyze this issue and open a PR with a fix
              </div>
            </div>
            {/* Toggle switch */}
            <div
              style={{
                position: 'relative',
                width: 36,
                height: 20,
                borderRadius: 99,
                background: autoFixChecked ? 'var(--nope-accent)' : 'var(--nope-border-hover)',
                transition: 'background 150ms var(--nope-ease-out-cubic)',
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
                  background: '#ffffff',
                  transition: 'left 150ms var(--nope-ease-out-cubic)',
                  boxShadow: 'var(--nope-shadow-toggle)',
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
