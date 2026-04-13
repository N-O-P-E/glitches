import AssigneeSelect from '../components/AssigneeSelect';
import ConnectorRow from '../components/ConnectorRow';
import JiraEpicSelect from '../components/JiraEpicSelect';
import JiraProjectSelect from '../components/JiraProjectSelect';
import LabelSelect from '../components/LabelSelect';
import SearchableSelect from '../components/SearchableSelect';
import { SettingsCard } from '@extension/ui';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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

const BRANCH_PRIORITY = ['main', 'master'];
const URL_PRESETS_STORAGE_KEY = 'createIssueUrlPresets';

interface UrlPresetSettings {
  selectedRepo: string;
  selectedBranch: string;
  selectedLabels: string[];
  selectedAssignee: string;
  autoFixChecked: boolean;
  selectedJiraProject: string;
  selectedIssueType: string;
  selectedJiraEpic: string;
  selectedJiraAssignee: string;
  selectedJiraPriority: string;
}

const normalizePresetKey = (urlString: string): string => {
  try {
    const url = new URL(urlString);
    const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    return `${hostname}${pathname}`;
  } catch {
    return '';
  }
};

const normalizePresetSettings = (settings: UrlPresetSettings): UrlPresetSettings => ({
  ...settings,
  selectedLabels: [...settings.selectedLabels].sort((a, b) => a.localeCompare(b)),
});

const arePresetSettingsEqual = (a: UrlPresetSettings, b: UrlPresetSettings): boolean =>
  JSON.stringify(normalizePresetSettings(a)) === JSON.stringify(normalizePresetSettings(b));

const compareBranches = (a: string, b: string) => {
  const normalizedA = a.toLowerCase();
  const normalizedB = b.toLowerCase();
  const priorityA = BRANCH_PRIORITY.indexOf(normalizedA);
  const priorityB = BRANCH_PRIORITY.indexOf(normalizedB);

  if (priorityA !== -1 || priorityB !== -1) {
    if (priorityA === -1) return 1;
    if (priorityB === -1) return -1;
    return priorityA - priorityB;
  }

  return normalizedA.localeCompare(normalizedB);
};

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
  const [environmentExpanded, setEnvironmentExpanded] = useState(false);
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

  const [selectedJiraProject, setSelectedJiraProject] = useState('');
  const [selectedJiraEpic, setSelectedJiraEpic] = useState('');
  const [jiraIssueTypes, setJiraIssueTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedIssueType, setSelectedIssueType] = useState('');
  const [jiraAssignees, setJiraAssignees] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [selectedJiraAssignee, setSelectedJiraAssignee] = useState('');
  const [jiraPriorities, setJiraPriorities] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedJiraPriority, setSelectedJiraPriority] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [jiraDomain, setJiraDomain] = useState('');

  const [liveBrowserMetadata, setLiveBrowserMetadata] = useState<BrowserMetadata | null>(browserMetadata);

  // Submit result state
  const [successUrl, setSuccessUrl] = useState('');
  const [autoFixResult, setAutoFixResult] = useState<string | null>(null);
  const [autoFixError, setAutoFixError] = useState<string | null>(null);
  const [activeTabUrl, setActiveTabUrl] = useState('');
  const [presetSaveState, setPresetSaveState] = useState<'idle' | 'saved' | 'forgotten'>('idle');
  const [savedPreset, setSavedPreset] = useState<UrlPresetSettings | null>(null);
  const presetAppliedRef = useRef(false);
  const githubSelected = !!githubConnected;
  const jiraSelected = !!jiraConnected;
  const currentPageUrl = recordingData?.pageUrl || captureData?.pageUrl || activeTabUrl;
  const presetKey = normalizePresetKey(currentPageUrl);
  const currentPresetDraft: UrlPresetSettings = useMemo(
    () => ({
      selectedRepo,
      selectedBranch,
      selectedLabels,
      selectedAssignee,
      autoFixChecked,
      selectedJiraProject,
      selectedIssueType,
      selectedJiraEpic,
      selectedJiraAssignee,
      selectedJiraPriority,
    }),
    [
      selectedRepo,
      selectedBranch,
      selectedLabels,
      selectedAssignee,
      autoFixChecked,
      selectedJiraProject,
      selectedIssueType,
      selectedJiraEpic,
      selectedJiraAssignee,
      selectedJiraPriority,
    ],
  );
  const hasPreset = !!savedPreset;
  const isPresetDirty = !!savedPreset && !arePresetSettingsEqual(currentPresetDraft, savedPreset);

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
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.url) setActiveTabUrl(tab.url);
    });
  }, []);

  useEffect(() => {
    chrome.storage.local.get('githubPatUser').then(result => {
      if (result.githubPatUser) setGithubUsername(result.githubPatUser as string);
    });
    chrome.storage.local.get('jiraDomain').then(result => {
      if (result.jiraDomain) setJiraDomain(result.jiraDomain as string);
    });
    chrome.storage.local.get(['selectedRepo', 'selectedBranch', 'repoList']).then(result => {
      // Avoid overriding URL preset values when a preset has been applied.
      if (!presetAppliedRef.current) {
        if (result.selectedRepo) setSelectedRepo(result.selectedRepo as string);
        if (result.selectedBranch) setSelectedBranch(result.selectedBranch as string);
      }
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
      // Avoid overriding URL preset values when a preset has been applied.
      if (!presetAppliedRef.current && result.selectedJiraProject) {
        setSelectedJiraProject(result.selectedJiraProject as string);
      }
    });
  }, []);

  useEffect(() => {
    if (!presetKey) {
      presetAppliedRef.current = false;
      setSavedPreset(null);
      return;
    }
    chrome.storage.local.get(URL_PRESETS_STORAGE_KEY).then(result => {
      const allPresets = (result[URL_PRESETS_STORAGE_KEY] as Record<string, UrlPresetSettings> | undefined) ?? {};
      const preset = allPresets[presetKey];
      if (!preset) {
        presetAppliedRef.current = false;
        setSavedPreset(null);
        return;
      }
      presetAppliedRef.current = true;
      setSavedPreset(preset);

      setSelectedRepo(preset.selectedRepo || '');
      setSelectedBranch(preset.selectedBranch || '');
      setSelectedLabels(Array.isArray(preset.selectedLabels) ? preset.selectedLabels : []);
      setSelectedAssignee(preset.selectedAssignee || '');
      setAutoFixChecked(!!preset.autoFixChecked);
      setSelectedJiraProject(preset.selectedJiraProject || '');
      setSelectedIssueType(preset.selectedIssueType || '');
      setSelectedJiraEpic(preset.selectedJiraEpic || '');
      setSelectedJiraAssignee(preset.selectedJiraAssignee || '');
      setSelectedJiraPriority(preset.selectedJiraPriority || '');

      void chrome.storage.local.set({
        selectedRepo: preset.selectedRepo || '',
        selectedBranch: preset.selectedBranch || '',
        selectedJiraProject: preset.selectedJiraProject || '',
      });
    });
  }, [presetKey]);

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
          const sortedBranches = [...response.branches].sort((a, b) => compareBranches(a.name, b.name));
          setBranches(sortedBranches);
          chrome.storage.local.get('selectedBranch').then(result => {
            const saved = result.selectedBranch as string | undefined;
            if (saved && sortedBranches.some(b => b.name === saved)) {
              setSelectedBranch(saved);
            } else {
              const defaultBranch =
                sortedBranches.find(b => b.default)?.name ??
                sortedBranches.find(b => BRANCH_PRIORITY.includes(b.name.toLowerCase()))?.name ??
                sortedBranches[0]?.name ??
                '';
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

  const handleSavePreset = useCallback(async () => {
    if (!presetKey) return;
    const preset: UrlPresetSettings = currentPresetDraft;

    const current = await chrome.storage.local.get(URL_PRESETS_STORAGE_KEY);
    const allPresets = (current[URL_PRESETS_STORAGE_KEY] as Record<string, UrlPresetSettings> | undefined) ?? {};
    await chrome.storage.local.set({
      [URL_PRESETS_STORAGE_KEY]: {
        ...allPresets,
        [presetKey]: preset,
      },
    });
    setSavedPreset(preset);
    setPresetSaveState('saved');
  }, [presetKey, currentPresetDraft]);

  const handleForgetPreset = useCallback(async () => {
    if (!presetKey) return;
    const current = await chrome.storage.local.get(URL_PRESETS_STORAGE_KEY);
    const allPresets = (current[URL_PRESETS_STORAGE_KEY] as Record<string, UrlPresetSettings> | undefined) ?? {};
    if (!(presetKey in allPresets)) return;
    const rest = { ...allPresets };
    delete rest[presetKey];
    await chrome.storage.local.set({ [URL_PRESETS_STORAGE_KEY]: rest });
    setSavedPreset(null);
    setPresetSaveState('forgotten');
  }, [presetKey]);

  useEffect(() => {
    if (presetSaveState === 'idle') return;
    const timeout = setTimeout(() => setPresetSaveState('idle'), 1800);
    return () => clearTimeout(timeout);
  }, [presetSaveState]);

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

  const openOptionsSection = useCallback((section: 'github' | 'jira') => {
    void chrome.runtime.sendMessage({
      type: 'OPEN_OPTIONS_PAGE',
      payload: { section },
    });
  }, []);

  if (successUrl !== undefined && successUrl !== '') {
    return (
      <main className="create-issue-success">
        <section className="create-issue-success-card" aria-live="polite">
          <div className="create-issue-success-icon">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="create-issue-success-icon-svg">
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

          <h2 className="create-issue-success-title">Issue reported</h2>

          <p className="create-issue-success-subtitle">
            {autoFixResult === 'triggered'
              ? 'Claude Code is analyzing the issue and will open a PR with the fix.'
              : autoFixResult === 'no-workflow'
                ? 'Issue labeled for auto-fix, but the workflow file is missing. Add it via Settings to enable Claude Code.'
                : autoFixResult === 'failed'
                  ? `Auto-fix setup failed${autoFixError ? `: ${autoFixError}` : '.'}`
                  : 'Now use your favorite claw to fix this issue properly.'}
          </p>

          <a
            href={successUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onSuccess()}
            className="create-issue-success-link">
            {successUrl.includes('atlassian') ? 'View in Jira' : 'View on GitHub'}
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true">
              <path
                d="M9.75027 5.52371L10.7168 4.55722C13.1264 2.14759 17.0332 2.14759 19.4428 4.55722C21.8524 6.96684 21.8524 10.8736 19.4428 13.2832L18.4742 14.2519M5.52886 9.74513L4.55722 10.7168C2.14759 13.1264 2.1476 17.0332 4.55722 19.4428C6.96684 21.8524 10.8736 21.8524 13.2832 19.4428L14.2478 18.4782M9.5 14.5L14.5 9.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </a>

          <button onClick={onSuccess} className="create-issue-success-secondary-btn">
            Report another issue
          </button>
          {autoFixResult === 'no-workflow' && (
            <button onClick={() => onOpenWizard?.(2)} className="create-issue-success-setup-btn">
              Complete Claude Code setup
            </button>
          )}
        </section>
      </main>
    );
  }

  const isSubmitDisabled =
    submitting ||
    (!githubSelected && !jiraSelected) ||
    (githubSelected && !selectedRepo) ||
    (jiraSelected && !selectedJiraProject);

  const videoStatusClass =
    videoUploadStatus?.status === 'uploading'
      ? 'create-issue-video-status create-issue-video-status--uploading'
      : videoUploadStatus?.status === 'success'
        ? 'create-issue-video-status create-issue-video-status--success'
        : 'create-issue-video-status create-issue-video-status--error';

  const presetButtonClass = [
    'create-issue-preset-btn',
    presetSaveState === 'saved'
      ? 'create-issue-preset-btn--saved'
      : presetSaveState === 'forgotten'
        ? 'create-issue-preset-btn--forgotten'
        : isPresetDirty
          ? 'create-issue-preset-btn--dirty'
          : '',
    !presetKey || submitting ? 'create-issue-preset-btn--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main className="sidepanel-view">
      <header className="create-issue-header">
        <button onClick={onBack} className="icon-btn create-issue-back-btn" aria-label="Back">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M19.25 12H4.75M11 5.75L4.75 12L11 18.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h1 className="create-issue-title">Create Issue</h1>
      </header>

      <form
        className="create-issue-form"
        onSubmit={e => {
          e.preventDefault();
          void handleSubmit();
        }}>
        <SettingsCard title="Issue details">
          <div className="card-section">
            {videoUploadStatus && (
              <div className={videoStatusClass}>
                <span className="create-issue-video-status-label">
                  {videoUploadStatus.status === 'uploading' && 'Processing recording...'}
                  {videoUploadStatus.status === 'success' && 'Recording ready'}
                  {videoUploadStatus.status === 'error' && 'Recording failed — issue will be created without video'}
                </span>
                {videoUploadStatus.status === 'success' && videoUploadStatus.videoUrl && (
                  <a
                    href={videoUploadStatus.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="create-issue-video-status-link">
                    Preview
                  </a>
                )}
              </div>
            )}
            <label htmlFor="issue-description" className="create-issue-field-label">
              What happened?
            </label>
            <textarea
              id="issue-description"
              placeholder="Describe what happened, what you expected, and how to reproduce it..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="create-issue-description-input"
            />
          </div>

          {liveBrowserMetadata && (
            <section className="create-issue-environment">
              <button
                type="button"
                onClick={() => setEnvironmentExpanded(prev => !prev)}
                className="create-issue-environment-toggle"
                aria-expanded={environmentExpanded}>
                <span className="create-issue-environment-label">Environment</span>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  className={`create-issue-environment-chevron ${environmentExpanded ? 'create-issue-environment-chevron--expanded' : ''}`}>
                  <path
                    d="M6.75 9.75L12 15L17.25 9.75"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {environmentExpanded && (
                <div className="create-issue-environment-content">
                  <div className="create-issue-environment-panel">
                    <div className="create-issue-environment-tags">
                      <span className="create-issue-environment-tag">
                        {liveBrowserMetadata.browser.name} {liveBrowserMetadata.browser.version}
                      </span>
                      <span className="create-issue-environment-tag">
                        {liveBrowserMetadata.os.name} {liveBrowserMetadata.os.version}
                      </span>
                      <span className="create-issue-environment-tag">
                        {liveBrowserMetadata.device.screenWidth}×{liveBrowserMetadata.device.screenHeight} @
                        {liveBrowserMetadata.device.pixelRatio}x
                      </span>
                      <span className="create-issue-environment-tag">{liveBrowserMetadata.device.colorScheme}</span>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </SettingsCard>

        <div className="sidepanel-connectors-card">
          <div className="card-header">
            <span className="card-header-title">Connectors</span>
          </div>

          {/* GitHub row */}
          <ConnectorRow
            name="GitHub"
            dotTone={githubConnected ? 'green' : 'red'}
            statusTone={githubConnected ? 'secondary' : 'tertiary'}
            chevronDirection={githubConnected ? 'down' : 'right'}
            interactive={!githubConnected}
            borderBottom={githubConnected}
            status={githubConnected ? (githubUsername ? `@${githubUsername}` : 'Connected') : 'Setup in options'}
            onClick={() => {
              if (!githubConnected) openOptionsSection('github');
            }}
          />

          {githubConnected && (
            <>
              <div className="card-section create-issue-row create-issue-row--two-col">
                <div className="create-issue-col create-issue-col--grow">
                  <SearchableSelect
                    label="Repository"
                    value={selectedRepo}
                    onChange={repo => {
                      setSelectedRepo(repo);
                      setSelectedBranch('');
                      setBranches([]);
                      chrome.storage.local.set({ selectedRepo: repo, selectedBranch: '' });
                    }}
                    options={repos.map(r => ({ value: r, label: r.split('/')[1] ?? r, searchText: r }))}
                    placeholder="Select repo..."
                  />
                </div>
                {selectedRepo && (
                  <div className="create-issue-col create-issue-col--grow">
                    <SearchableSelect
                      label="Branch"
                      value={selectedBranch}
                      loading={branchesLoading}
                      onChange={branch => {
                        setSelectedBranch(branch);
                        chrome.storage.local.set({ selectedBranch: branch });
                      }}
                      options={branches.map(branch => ({
                        value: branch.name,
                        label: branch.name,
                        searchText: branch.name,
                      }))}
                      placeholder={branchesLoading ? 'Loading branches...' : 'Select branch'}
                      emptyMessage="No branches found"
                    />
                  </div>
                )}
              </div>

              {selectedRepo && (
                <div className="card-section card-section--divided create-issue-row create-issue-row--two-col-wide">
                  <LabelSelect repo={selectedRepo} selected={selectedLabels} onChange={setSelectedLabels} />
                  <AssigneeSelect repo={selectedRepo} selected={selectedAssignee} onChange={setSelectedAssignee} />
                </div>
              )}

              {autoFixAvailable && repoHasSecret === true && repoHasWorkflow === true && (
                <div
                  className="card-section card-section--divided create-issue-autofix-switch"
                  role="switch"
                  aria-checked={autoFixChecked}
                  tabIndex={0}
                  onClick={() => setAutoFixChecked(v => !v)}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setAutoFixChecked(v => !v)}>
                  <div className="create-issue-autofix-copy">
                    <div className="create-issue-autofix-title">Auto-fix with Claude Code</div>
                    <div className="create-issue-autofix-subtitle">
                      Claude Code will analyze this issue and open a PR with a fix
                    </div>
                  </div>
                  <div className={`create-issue-toggle ${autoFixChecked ? 'create-issue-toggle--checked' : ''}`}>
                    <div className="create-issue-toggle-knob" />
                  </div>
                </div>
              )}
            </>
          )}

          {/* Jira row */}
          <ConnectorRow
            name="Jira"
            dotTone={jiraConnected ? 'green' : 'red'}
            statusTone={jiraConnected ? 'secondary' : 'tertiary'}
            chevronDirection={jiraConnected ? 'down' : 'right'}
            interactive={!jiraConnected}
            borderTop
            borderBottom={jiraConnected}
            status={jiraConnected ? (jiraDomain ? jiraDomain : 'Connected') : 'Setup in options'}
            onClick={() => {
              if (!jiraConnected) openOptionsSection('jira');
            }}
          />

          {jiraConnected ? (
            <>
              <div className="card-section create-issue-row create-issue-row--jira-top">
                <div className="create-issue-col create-issue-col--grow create-issue-col--relative">
                  <JiraProjectSelect
                    selected={selectedJiraProject}
                    onChange={key => {
                      setSelectedJiraProject(key);
                      setSelectedJiraEpic('');
                      chrome.storage.local.set({ selectedJiraProject: key });
                    }}
                  />
                </div>
                <div className="create-issue-col create-issue-col--fixed">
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
                <div className="card-section card-section--divided">
                  <JiraEpicSelect
                    projectKey={selectedJiraProject}
                    selected={selectedJiraEpic}
                    onChange={setSelectedJiraEpic}
                  />
                </div>
              )}
              {selectedJiraProject && (
                <div className="card-section card-section--divided create-issue-row create-issue-row--jira-secondary">
                  <div className="create-issue-col create-issue-col--grow">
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
                  <div className="create-issue-col create-issue-col--fixed">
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
              <div className="card-section card-section--divided">
                <label htmlFor="jira-title" className="create-issue-field-label">
                  Jira title
                </label>
                <input
                  id="jira-title"
                  type="text"
                  placeholder="Issue title..."
                  value={jiraTitle}
                  onChange={e => setJiraTitle(e.target.value)}
                  className="create-issue-text-input"
                />
              </div>
            </>
          ) : null}
        </div>

        {error && (
          <div className="create-issue-error-banner" role="alert">
            <span
              dangerouslySetInnerHTML={{
                __html: error.replace(
                  /(https?:\/\/[^\s]+)/g,
                  '<a href="$1" target="_blank" rel="noopener noreferrer" class="create-issue-error-link">$1</a>',
                ),
              }}
            />
            <button
              type="button"
              onClick={() => {
                setError('');
                void handleSubmit();
              }}
              className="create-issue-error-retry">
              Retry
            </button>
          </div>
        )}

        <div className="create-issue-submit-row">
          <button
            type="button"
            onClick={() => void (hasPreset && !isPresetDirty ? handleForgetPreset() : handleSavePreset())}
            disabled={!presetKey || submitting}
            title={
              !presetKey
                ? 'No page URL found yet'
                : hasPreset && !isPresetDirty
                  ? `Forget preset for ${presetKey}`
                  : hasPreset
                    ? `Update preset for ${presetKey}`
                    : `Save preset for ${presetKey}`
            }
            aria-label={
              hasPreset && !isPresetDirty
                ? 'Forget preset for this URL'
                : hasPreset
                  ? 'Update preset for this URL'
                  : 'Save current settings as preset for this URL'
            }
            className={presetButtonClass}>
            {hasPreset && !isPresetDirty ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4.75 6.5L5.65512 19.3901C5.72868 20.4377 6.6 21.25 7.6502 21.25H16.3498C17.4 21.25 18.2713 20.4377 18.3449 19.3901L19.25 6.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M10 10.5V16.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 10.5V16.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M3.25 5.75H20.75"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5246 5.58289C8.73079 3.84652 10.2081 2.5 12 2.5C13.7919 2.5 15.2692 3.84652 15.4754 5.58289"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M3.75 5.75C3.75 4.64543 4.64543 3.75 5.75 3.75H16.4216C16.952 3.75 17.4607 3.96071 17.8358 4.33579L19.6642 6.16421C20.0393 6.53929 20.25 7.04799 20.25 7.57843V18.25C20.25 19.3546 19.3546 20.25 18.25 20.25H5.75C4.64543 20.25 3.75 19.3546 3.75 18.25V5.75Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7.75 19.25V13.75C7.75 13.1977 8.19772 12.75 8.75 12.75H15.25C15.8023 12.75 16.25 13.1977 16.25 13.75V19.25C16.25 19.8023 15.8023 20.25 15.25 20.25H8.75C8.19772 20.25 7.75 19.8023 7.75 19.25Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7.75 3.75V7.25C7.75 7.80228 8.19772 8.25 8.75 8.25H15.25C15.8023 8.25 16.25 7.80228 16.25 7.25V3.75"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>

          <button
            type="submit"
            disabled={isSubmitDisabled}
            className={`btn btn-primary btn-full create-issue-submit-btn ${isSubmitDisabled ? 'create-issue-submit-btn--disabled' : ''}`}>
            {submitting ? (
              'Submitting...'
            ) : (
              <span className="create-issue-submit-btn-content">
                Submit
                <span className="create-issue-submit-shortcut">{'\u2318'} + Enter</span>
              </span>
            )}
          </button>
        </div>
        {presetSaveState === 'saved' && (
          <p className="create-issue-preset-feedback create-issue-preset-feedback--saved">
            Preset saved for this page.
          </p>
        )}
        {presetSaveState === 'forgotten' && (
          <p className="create-issue-preset-feedback create-issue-preset-feedback--forgotten">
            Preset removed for this page.
          </p>
        )}
      </form>
    </main>
  );
}
