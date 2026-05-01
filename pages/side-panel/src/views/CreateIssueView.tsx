import { uploadProductiveAttachmentFromDataUrl } from './uploadProductiveAttachment';
import AssigneeSelect from '../components/AssigneeSelect';
import ConnectorFieldsWrap from '../components/ConnectorFieldsWrap';
import ConnectorRow from '../components/ConnectorRow';
import JiraEpicSelect from '../components/JiraEpicSelect';
import JiraIssueSelect from '../components/JiraIssueSelect';
import JiraProjectSelect from '../components/JiraProjectSelect';
import LabelSelect from '../components/LabelSelect';
import MentionInput from '../components/MentionInput';
import ProductiveProjectSelect from '../components/ProductiveProjectSelect';
import ProductiveTaskListSelect from '../components/ProductiveTaskListSelect';
import SearchableSelect from '../components/SearchableSelect';
import { SettingsCard } from '@extension/ui';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { VideoUploadStatus } from './HomeView';
// Platform type kept for reference but multi-select booleans are used instead
import type { BrowserMetadata, AutoFixSettings, RecordingCompleteMessage, JiraCommentSegment } from '@extension/shared';

const segmentsToText = (segments: JiraCommentSegment[]): string =>
  segments.map(s => (s.type === 'text' ? s.text : `@${s.displayName}`)).join('');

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
  onDismissOverlay?: (url?: string) => void;
  onOpenWizard?: (chapter: 1 | 2) => void;
  githubConnected?: boolean;
  jiraConnected?: boolean;
  productiveConnected?: boolean;
}

const BRANCH_PRIORITY = ['main', 'master'];
const URL_PRESETS_STORAGE_KEY = 'createIssueUrlPresets';
const JIRA_PROJECT_PRESETS_KEY = 'jiraProjectPresets';
const CONNECTOR_ENABLED_KEY = 'connectorEnabledPresets';

interface ConnectorEnabledPreset {
  github: boolean;
  jira: boolean;
  productive: boolean;
}

const normalizeHostnameKey = (urlString: string): string => {
  try {
    return new URL(urlString).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** Per-page URL: only repo + branch are remembered; labels/assignees always start empty. */
interface UrlRepoBranchPreset {
  selectedRepo: string;
  selectedBranch: string;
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

const pickRepoBranchFromStored = (raw: unknown): UrlRepoBranchPreset => {
  if (!raw || typeof raw !== 'object') return { selectedRepo: '', selectedBranch: '' };
  const o = raw as Record<string, unknown>;
  return {
    selectedRepo: typeof o.selectedRepo === 'string' ? o.selectedRepo : '',
    selectedBranch: typeof o.selectedBranch === 'string' ? o.selectedBranch : '',
  };
};

const localeSort = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });

export default function CreateIssueView({
  captureData,
  browserMetadata,
  recordingData,
  videoUploadStatus,
  onBack,
  onSuccess,
  onDismissOverlay,
  // onOpenWizard removed (Complete Claude Code setup button no longer shown)
  githubConnected,
  jiraConnected,
  productiveConnected,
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
  const [jiraMode, setJiraMode] = useState<'create' | 'comment'>('create');
  const [selectedJiraIssue, setSelectedJiraIssue] = useState('');
  const [commentSegments, setCommentSegments] = useState<JiraCommentSegment[]>([]);
  const [commentIncludeEnvironment, setCommentIncludeEnvironment] = useState(false);
  const [jiraIssueTypes, setJiraIssueTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedIssueType, setSelectedIssueType] = useState('');
  const [jiraAssignees, setJiraAssignees] = useState<Array<{ accountId: string; displayName: string }>>([]);
  const [selectedJiraAssignee, setSelectedJiraAssignee] = useState('');
  const [jiraPriorities, setJiraPriorities] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedJiraPriority, setSelectedJiraPriority] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [jiraDomain, setJiraDomain] = useState('');

  // Productive state
  const [selectedProductiveProject, setSelectedProductiveProject] = useState('');
  const [selectedProductiveTaskList, setSelectedProductiveTaskList] = useState('');
  const [productivePeople, setProductivePeople] = useState<Array<{ id: string; displayName: string }>>([]);
  const [selectedProductiveAssignee, setSelectedProductiveAssignee] = useState('');
  const [productiveDisplayName, setProductiveDisplayName] = useState('');

  const [liveBrowserMetadata, setLiveBrowserMetadata] = useState<BrowserMetadata | null>(browserMetadata);

  // Submit result state
  const [successUrl, setSuccessUrl] = useState('');
  const [autoFixResult, setAutoFixResult] = useState<string | null>(null);
  const [, setAutoFixError] = useState<string | null>(null);
  // Field-level validation errors. Populated when the user clicks Submit with
  // a required selection missing — the affected dropdown gets a red outline
  // and a small inline message below it. Cleared per-field as soon as the
  // user makes a selection.
  const [validationErrors, setValidationErrors] = useState<Set<string>>(new Set());
  const clearValidationError = useCallback((key: string) => {
    setValidationErrors(prev => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);
  const [submitResults, setSubmitResults] = useState<
    Array<{
      platform: 'github' | 'jira' | 'productive';
      success: boolean;
      url?: string;
      taskId?: string;
      error?: string;
    }>
  >([]);
  const [activeTabUrl, setActiveTabUrl] = useState('');
  /** False until repo/branch are loaded from URL-scoped storage (avoids auto-save overwriting before hydrate). */
  const [urlPresetReady, setUrlPresetReady] = useState(false);
  const [jiraPresetReady, setJiraPresetReady] = useState(false);
  // Per-domain connector enabled toggles.
  // null = preset not yet loaded; true/false = loaded value.
  const [githubEnabled, setGithubEnabled] = useState<boolean | null>(null);
  const [jiraEnabled, setJiraEnabled] = useState<boolean | null>(null);
  const [productiveEnabled, setProductiveEnabled] = useState<boolean | null>(null);
  const [connectorPresetReady, setConnectorPresetReady] = useState(false);
  // Only enable CSS transitions after the user has manually toggled (not on initial load)
  const [connectorTransitionsEnabled, setConnectorTransitionsEnabled] = useState(false);
  // Toggles only shown when ≥2 connectors are connected
  const multipleConnected = [githubConnected, jiraConnected, productiveConnected].filter(Boolean).length > 1;
  // Treat null (loading) as enabled so submit works while preset is loading
  const githubSelected = !!githubConnected && (githubEnabled ?? true);
  const jiraSelected = !!jiraConnected && (jiraEnabled ?? true);
  const jiraCommentMode = jiraSelected && jiraMode === 'comment';
  const productiveSelected = !!productiveConnected && (productiveEnabled ?? true);
  const currentPageUrl = recordingData?.pageUrl || captureData?.pageUrl || activeTabUrl;
  const presetKey = normalizePresetKey(currentPageUrl);
  const hostnameKey = normalizeHostnameKey(currentPageUrl);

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
    chrome.storage.local.get(['repoList']).then(result => {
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

  // Load Productive defaults on mount
  useEffect(() => {
    chrome.storage.local.get(['selectedProductiveProject', 'selectedProductiveTaskList', 'productiveUser'], result => {
      if (result.selectedProductiveProject) setSelectedProductiveProject(result.selectedProductiveProject as string);
      if (result.selectedProductiveTaskList) setSelectedProductiveTaskList(result.selectedProductiveTaskList as string);
      if (result.productiveUser) setProductiveDisplayName(result.productiveUser as string);
    });
  }, []);

  // Per-domain Jira project: restore saved project for this hostname, fallback to global.
  useEffect(() => {
    setJiraPresetReady(false);
    if (!hostnameKey) {
      chrome.storage.local.get(['selectedJiraProject'], result => {
        if (result.selectedJiraProject) setSelectedJiraProject(result.selectedJiraProject as string);
        setJiraPresetReady(true);
      });
      return;
    }
    void chrome.storage.local.get(JIRA_PROJECT_PRESETS_KEY).then(result => {
      const allPresets = (result[JIRA_PROJECT_PRESETS_KEY] as Record<string, string> | undefined) ?? {};
      const saved = allPresets[hostnameKey];
      if (saved) {
        setSelectedJiraProject(saved);
        setSelectedJiraEpic('');
        setJiraPresetReady(true);
      } else {
        // No hostname preset yet — try global fallback
        chrome.storage.local.get(['selectedJiraProject'], r => {
          if (r.selectedJiraProject) setSelectedJiraProject(r.selectedJiraProject as string);
          setJiraPresetReady(true);
        });
      }
    });
  }, [hostnameKey]);

  // Per-URL repo/branch: new path → empty until saved; returning path → restore. Labels/assignee always cleared on URL change.
  useEffect(() => {
    setSelectedLabels([]);
    setSelectedAssignee('');

    if (!presetKey) {
      setSelectedRepo('');
      setSelectedBranch('');
      setUrlPresetReady(true);
      return;
    }

    setUrlPresetReady(false);
    chrome.storage.local.get(URL_PRESETS_STORAGE_KEY).then(result => {
      const allPresets = (result[URL_PRESETS_STORAGE_KEY] as Record<string, unknown> | undefined) ?? {};
      const { selectedRepo: repo, selectedBranch: branch } = pickRepoBranchFromStored(allPresets[presetKey]);
      setSelectedRepo(repo);
      setSelectedBranch(branch);
      void chrome.storage.local.set({ selectedRepo: repo, selectedBranch: branch });
      setUrlPresetReady(true);
    });
  }, [presetKey]);

  // Auto-save repo + branch for this URL (and global selected repo/branch for the rest of the extension).
  useEffect(() => {
    if (!presetKey || !urlPresetReady) return;
    const t = window.setTimeout(() => {
      void chrome.storage.local.get(URL_PRESETS_STORAGE_KEY).then(result => {
        const allPresets = (result[URL_PRESETS_STORAGE_KEY] as Record<string, UrlRepoBranchPreset> | undefined) ?? {};
        const entry: UrlRepoBranchPreset = { selectedRepo, selectedBranch };
        void chrome.storage.local.set({
          [URL_PRESETS_STORAGE_KEY]: { ...allPresets, [presetKey]: entry },
          selectedRepo,
          selectedBranch,
        });
      });
    }, 300);
    return () => clearTimeout(t);
  }, [presetKey, selectedRepo, selectedBranch, urlPresetReady]);

  // Auto-save Jira project per domain (and globally for compatibility)
  useEffect(() => {
    if (!hostnameKey || !jiraPresetReady || !selectedJiraProject) return;
    const t = window.setTimeout(() => {
      void chrome.storage.local.get(JIRA_PROJECT_PRESETS_KEY).then(result => {
        const allPresets = (result[JIRA_PROJECT_PRESETS_KEY] as Record<string, string> | undefined) ?? {};
        void chrome.storage.local.set({
          [JIRA_PROJECT_PRESETS_KEY]: { ...allPresets, [hostnameKey]: selectedJiraProject },
          selectedJiraProject,
        });
      });
    }, 300);
    return () => clearTimeout(t);
  }, [hostnameKey, selectedJiraProject, jiraPresetReady]);

  // Load per-domain connector enabled state.
  // Content is only rendered AFTER this resolves (connectorPresetReady),
  // so the panel always opens in the correct state with no visible animation.
  useEffect(() => {
    setConnectorPresetReady(false);
    setConnectorTransitionsEnabled(false);
    setGithubEnabled(null);
    setJiraEnabled(null);
    setProductiveEnabled(null);
    void chrome.storage.local.get(CONNECTOR_ENABLED_KEY).then(result => {
      const all = (result[CONNECTOR_ENABLED_KEY] as Record<string, ConnectorEnabledPreset> | undefined) ?? {};
      const preset = hostnameKey ? all[hostnameKey] : undefined;
      setGithubEnabled(preset?.github ?? true);
      setJiraEnabled(preset?.jira ?? true);
      setProductiveEnabled(preset?.productive ?? true);
      setConnectorPresetReady(true);
    });
  }, [hostnameKey, githubConnected, jiraConnected, productiveConnected]);

  // Auto-save connector enabled state per domain
  useEffect(() => {
    if (
      !hostnameKey ||
      !connectorPresetReady ||
      githubEnabled === null ||
      jiraEnabled === null ||
      productiveEnabled === null
    )
      return;
    const t = window.setTimeout(() => {
      void chrome.storage.local.get(CONNECTOR_ENABLED_KEY).then(result => {
        const all = (result[CONNECTOR_ENABLED_KEY] as Record<string, ConnectorEnabledPreset> | undefined) ?? {};
        void chrome.storage.local.set({
          [CONNECTOR_ENABLED_KEY]: {
            ...all,
            [hostnameKey]: { github: githubEnabled, jira: jiraEnabled, productive: productiveEnabled },
          },
        });
      });
    }, 300);
    return () => clearTimeout(t);
  }, [hostnameKey, githubEnabled, jiraEnabled, productiveEnabled, connectorPresetReady]);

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

  // Fetch Productive people when project changes
  useEffect(() => {
    if (!selectedProductiveProject) return;
    chrome.runtime.sendMessage(
      { type: 'FETCH_PRODUCTIVE_PEOPLE', payload: { projectId: selectedProductiveProject } },
      (res: { success?: boolean; people?: Array<{ id: string; displayName: string }> } | undefined) => {
        if (res?.success && res.people) setProductivePeople(res.people);
      },
    );
  }, [selectedProductiveProject]);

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
          const sortedBranches = [...response.branches].sort((a, b) => localeSort(a.name, b.name));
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
    // Run validation up-front so a click on a "disabled-looking" submit
    // surfaces concrete field-level feedback instead of being a silent
    // no-op. Each entry maps to a dropdown / input that gets a red
    // outline + inline hint below.
    const errors = new Set<string>();
    if (!githubSelected && !jiraSelected && !productiveSelected) errors.add('platforms');
    if (githubSelected && !selectedRepo) errors.add('github-repo');
    if (jiraSelected && !selectedJiraProject) errors.add('jira-project');
    if (jiraSelected && jiraMode === 'comment' && !selectedJiraIssue) errors.add('jira-issue');
    if (jiraSelected && jiraMode === 'comment' && !recordingData && !captureDataRef.current) {
      errors.add('jira-capture');
    }
    if (productiveSelected && !selectedProductiveProject) errors.add('productive-project');
    if (productiveSelected && !selectedProductiveTaskList) errors.add('productive-tasklist');
    // Description (or comment text) is required — Productive's API explicitly
    // rejects empty `title`, and an empty body is an unhelpful issue anyway.
    // Pulled into client-side validation so the user gets a red field
    // outline up-front instead of an opaque 422 response.
    if (!description.trim()) errors.add('description');
    if (errors.size > 0) {
      setValidationErrors(errors);
      // Surface a top-level message too in case the missing field is off-screen.
      setError(
        errors.has('platforms')
          ? 'Pick at least one platform to send this to.'
          : 'Fill in the highlighted fields and try again.',
      );
      return;
    }
    setValidationErrors(new Set());
    setSubmitting(true);
    setError('');

    try {
      // If no capture data yet, request it from the content-UI overlay
      let data = captureDataRef.current;
      if (!data && recordingData) {
        // Recording-only flow: the video IS the artifact — don't snapshot
        // the active tab and pass it as a screenshot. Submit handlers treat
        // missing screenshotDataUrl as "no screenshot section" so the issue
        // body and platform attachments stay clean.
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const pageUrl = recordingData.pageUrl || tab?.url || '';
        data = {
          screenshotDataUrl: '',
          annotatedScreenshotDataUrl: '',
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
        platform: 'github' | 'jira' | 'productive';
        success: boolean;
        url?: string;
        error?: string;
        autoFixResult?: string;
        autoFixError?: string;
        // Identifiers used by the post-create cross-link phase. Only set on
        // successful creates (Jira comment-mode never sets `issueKey`).
        issueNumber?: number;
        issueKey?: string;
        taskId?: string;
        repo?: string;
      }>[] = [];

      if (githubSelected) {
        const ghPromise = (async () => {
          const response = (await chrome.runtime.sendMessage({
            type: 'CREATE_ISSUE',
            payload: {
              title: jiraTitle.trim() || undefined,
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
              // Always forward `videoDataUrl` when we have it — `handleCreateIssue`
              // uses it as a third-tier fallback (release-asset upload from the
              // background) when the side-panel uploads couldn't produce a
              // public URL. `videoUrl` is only set when one of those uploads
              // succeeded; either field alone is enough to surface the video.
              ...(recordingData?.videoUrl || recordingData?.videoDataUrl
                ? {
                    videoUrl: recordingData?.videoUrl,
                    videoDataUrl: recordingData?.videoDataUrl,
                    videoMimeType: recordingData?.mimeType,
                    videoDurationMs: recordingData?.durationMs,
                  }
                : {}),
            },
          })) as {
            success: boolean;
            issueUrl?: string;
            issueNumber?: number;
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
            issueNumber: response?.issueNumber,
            repo: selectedRepo,
          };
        })();
        promises.push(ghPromise);
      }

      if (jiraSelected && jiraMode === 'create') {
        const jiraPromise = new Promise<{
          platform: 'jira';
          success: boolean;
          url?: string;
          error?: string;
          issueKey?: string;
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
                issueKey: res?.issueKey,
              });
            },
          );
        });
        promises.push(jiraPromise);
      }

      if (jiraSelected && jiraMode === 'comment') {
        // Use the user's typed comment text as the Jira comment body. Fall
        // back to the shared `description` state if `commentSegments` is
        // empty — that happens when the user typed in the textarea before
        // switching to comment mode (the Comment input is empty but the
        // text they wrote is still in `description`).
        const segmentsForComment =
          commentSegments.length > 0
            ? commentSegments
            : description.trim()
              ? [{ type: 'text' as const, text: description.trim() }]
              : commentSegments;
        const commentPromise = new Promise<{
          platform: 'jira';
          success: boolean;
          url?: string;
          error?: string;
        }>(resolve => {
          chrome.runtime.sendMessage(
            {
              type: 'ADD_JIRA_COMMENT',
              payload: {
                issueKey: selectedJiraIssue,
                segments: segmentsForComment,
                annotatedScreenshotDataUrl: data.annotatedScreenshotDataUrl,
                screenshotDataUrl: data.screenshotDataUrl,
                videoDataUrl: recordingData?.videoDataUrl,
                videoUrl: recordingData?.videoUrl,
                videoDurationMs: recordingData?.durationMs,
                includeEnvironment: commentIncludeEnvironment,
                pageUrl: data.pageUrl,
                browserMetadata: liveBrowserMetadata ?? undefined,
              },
            },
            (res: { success?: boolean; commentUrl?: string; issueUrl?: string; error?: string }) => {
              resolve({
                platform: 'jira',
                success: !!res?.success,
                url: res?.commentUrl ?? res?.issueUrl,
                error: res?.error,
              });
            },
          );
        });
        promises.push(commentPromise);
      }

      if (productiveSelected) {
        const productivePromise = (async () => {
          // Upload the recording to Productive's S3 bucket from this side
          // panel, BEFORE asking the background to create the task. The
          // raw video bytes are far too large for `chrome.runtime.sendMessage`
          // (~32 MB structured-clone budget), so the background never sees
          // them — we just hand it the resulting attachment id, which it
          // links to the task.
          let preUploadedAttachmentIds: string[] | undefined;
          if (recordingData?.videoDataUrl) {
            const ext = recordingData.videoDataUrl.split(';')[0]?.split('/')[1] ?? 'mp4';
            const id = await uploadProductiveAttachmentFromDataUrl(recordingData.videoDataUrl, `recording.${ext}`);
            if (id) preUploadedAttachmentIds = [id];
          }

          const response = (await chrome.runtime.sendMessage({
            type: 'CREATE_PRODUCTIVE_TASK',
            payload: {
              projectId: selectedProductiveProject,
              taskListId: selectedProductiveTaskList,
              title: jiraTitle || description.slice(0, 80),
              description,
              assigneeId: selectedProductiveAssignee || undefined,
              pageUrl: data.pageUrl,
              viewportWidth: data.viewportWidth,
              viewportHeight: data.viewportHeight,
              region: data.region,
              htmlSnippet: data.htmlSnippet,
              browserMetadata: liveBrowserMetadata ?? undefined,
              videoUrl: recordingData?.videoUrl,
              videoDurationMs: recordingData?.durationMs,
              // Don't forward the raw bytes when we've already uploaded
              // them — sendMessage would still choke on the size.
              videoDataUrl: preUploadedAttachmentIds ? undefined : recordingData?.videoDataUrl,
              preUploadedAttachmentIds,
              // Auto-attach annotated screenshot — background handler runs this after task creation
              screenshotDataUrl: data.annotatedScreenshotDataUrl || data.screenshotDataUrl,
            },
          })) as { success: boolean; taskUrl?: string; taskId?: string; error?: string };

          return {
            platform: 'productive' as const,
            success: !!response?.success,
            url: response?.taskUrl,
            taskId: response?.taskId,
            error: response?.error,
          };
        })();
        promises.push(productivePromise);
      }

      // Run all platform submissions in parallel
      const results = await Promise.allSettled(promises);

      // Cross-link phase: when 2+ creates succeeded, append a "Linked tickets"
      // footer to each one's body/description pointing at the others. Jira
      // comment-mode is excluded — it has no `issueKey` because we're posting
      // to someone else's existing ticket and shouldn't rewrite its
      // description. Failures here are non-fatal; the success screen still
      // shows even if cross-linking partially fails.
      type CreateSuccess =
        | { platform: 'github'; url: string; repo: string; issueNumber: number }
        | { platform: 'jira'; url: string; issueKey: string }
        | { platform: 'productive'; url: string; taskId: string };
      const successes: CreateSuccess[] = [];
      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        const r = result.value;
        if (!r.success || !r.url) continue;
        if (r.platform === 'github' && r.repo && typeof r.issueNumber === 'number') {
          successes.push({ platform: 'github', url: r.url, repo: r.repo, issueNumber: r.issueNumber });
        } else if (r.platform === 'jira' && r.issueKey) {
          successes.push({ platform: 'jira', url: r.url, issueKey: r.issueKey });
        } else if (r.platform === 'productive' && r.taskId) {
          successes.push({ platform: 'productive', url: r.url, taskId: r.taskId });
        }
      }
      if (successes.length >= 2) {
        const buildLinksFor = (current: CreateSuccess) =>
          successes
            .filter(s => s !== current)
            .map(s => ({
              platform: s.platform,
              url: s.url,
              label:
                s.platform === 'github' ? `${s.repo}#${s.issueNumber}` : s.platform === 'jira' ? s.issueKey : undefined,
            }));
        const crossLinkPromises = successes.map(s => {
          const links = buildLinksFor(s);
          if (s.platform === 'github') {
            return chrome.runtime.sendMessage({
              type: 'APPEND_CROSS_LINKS_TO_GITHUB_ISSUE',
              payload: { repo: s.repo, issueNumber: s.issueNumber, links },
            });
          }
          if (s.platform === 'jira') {
            return chrome.runtime.sendMessage({
              type: 'APPEND_CROSS_LINKS_TO_JIRA_ISSUE',
              payload: { issueKey: s.issueKey, links },
            });
          }
          return chrome.runtime.sendMessage({
            type: 'APPEND_CROSS_LINKS_TO_PRODUCTIVE_TASK',
            payload: { taskId: s.taskId, links },
          });
        });
        const linkResults = await Promise.allSettled(crossLinkPromises);
        linkResults.forEach((res, idx) => {
          if (res.status === 'rejected') {
            console.warn('[VIR] Cross-link failed for', successes[idx].platform, res.reason);
          } else if (
            res.value &&
            typeof res.value === 'object' &&
            'success' in res.value &&
            res.value.success === false
          ) {
            console.warn(
              '[VIR] Cross-link failed for',
              successes[idx].platform,
              (res.value as { error?: string }).error,
            );
          }
        });
      }

      const errors: string[] = [];
      let finalUrl = '';

      for (const result of results) {
        if (result.status === 'fulfilled') {
          const r = result.value;
          if (r.success && r.url) {
            // Prefer GitHub URL, but take whatever succeeds
            if (!finalUrl || r.platform === 'github') finalUrl = r.url;
          } else if (!r.success) {
            const platformLabel =
              r.platform === 'jira' ? 'JIRA ticket' : r.platform === 'productive' ? 'Productive task' : 'GitHub issue';
            errors.push(r.error || `Failed to create ${platformLabel}`);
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

      const collected: typeof submitResults = [];
      for (const result of results) {
        if (result.status === 'fulfilled') {
          const r = result.value;
          collected.push({
            platform: r.platform,
            success: r.success,
            url: r.url,
            taskId: (r as { taskId?: string }).taskId,
            error: r.error,
          });
        }
      }
      setSubmitResults(collected);

      if (finalUrl) {
        setSuccessUrl(finalUrl);
        if (errors.length > 0) {
          // Partial success — show which platforms failed below the success screen
          setAutoFixError(errors.join(' · '));
        }
        // Dismiss the overlay — pass URL so SidePanel knows success is showing (prevents tab-switch reset)
        onDismissOverlay?.(finalUrl);
      }
      if (errors.length > 0 && !finalUrl) {
        setError(errors.join('; '));
        setSubmitting(false);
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
    selectedJiraPriority,
    jiraMode,
    selectedJiraIssue,
    commentSegments,
    commentIncludeEnvironment,
    liveBrowserMetadata,
    productiveSelected,
    selectedProductiveProject,
    selectedProductiveTaskList,
    selectedProductiveAssignee,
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

  const openAutofixOptions = useCallback(() => {
    void chrome.runtime.sendMessage({
      type: 'OPEN_OPTIONS_PAGE',
      payload: { section: 'autofix', repo: selectedRepo },
    });
  }, [selectedRepo]);

  if (successUrl !== undefined && successUrl !== '') {
    const platformLabels: Record<string, string> = {
      github: 'GitHub',
      jira: 'Jira',
      productive: 'Productive',
    };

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

          {autoFixResult === 'triggered' && (
            <p className="create-issue-success-subtitle">
              Claude Code is analyzing the issue and will open a PR with the fix.
            </p>
          )}
          {autoFixResult === 'no-workflow' && (
            <p className="create-issue-success-subtitle">
              Issue labeled for auto-fix, but the workflow file is missing.
            </p>
          )}

          {/* Per-platform result rows */}
          <div className="create-issue-results">
            {submitResults.map(r => (
              <div key={r.platform} className="create-issue-result-row">
                {/* dot */}
                <span className={`sidepanel-connector-dot sidepanel-connector-dot--${r.success ? 'green' : 'red'}`} />
                {/* platform name — flex:1 pushes link to the right */}
                <span className="create-issue-result-platform">{platformLabels[r.platform] ?? r.platform}</span>
                {/* right side: view link or error */}
                {r.success && r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="create-issue-result-link">
                    View
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </a>
                ) : (
                  !r.success && <span className="create-issue-result-error">{r.error ?? 'Failed'}</span>
                )}
              </div>
            ))}
          </div>

          <button onClick={onSuccess} className="btn btn-primary btn-full">
            Report another issue
          </button>
        </section>
      </main>
    );
  }

  // The button stays clickable when fields are missing — `handleSubmit` runs
  // validation and pops field-level error styling so the user sees *what*
  // needs filling rather than getting a silent no-op.
  // We DO block submission while the recording is still uploading, otherwise
  // the platform create handlers fire before `recordingData.videoUrl` /
  // `videoDataUrl` are populated and the video silently doesn't get
  // attached (most visible on Productive, where we only have a data-URL
  // path — GitHub also misses it but tends to look the same as a no-video
  // submission). The "Processing recording..." banner above already tells
  // the user why the button is dimmed.
  const isSubmitDisabled = submitting || videoUploadStatus?.status === 'uploading';

  const videoStatusClass =
    videoUploadStatus?.status === 'uploading'
      ? 'create-issue-video-status create-issue-video-status--uploading'
      : videoUploadStatus?.status === 'success'
        ? 'create-issue-video-status create-issue-video-status--success'
        : 'create-issue-video-status create-issue-video-status--error';

  return (
    <main className="sidepanel-view create-issue-view">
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
        <div className="sidepanel-connectors-card">
          <div className="card-header">
            <span className="card-header-title">Connectors</span>
            <button
              type="button"
              onClick={() => chrome.runtime.openOptionsPage()}
              className="card-header-status text-accent cursor-pointer hover:underline"
              title="Manage connectors in Settings">
              Settings
            </button>
          </div>

          {/* GitHub row — only when actually connected. Unconnected connectors
              live in Settings now; the per-row "Setup" affordance moved up to
              the header link. */}
          {githubConnected && (
            <ConnectorRow
              name="GitHub"
              dotTone="green"
              statusTone="secondary"
              chevronDirection="right"
              showChevron={false}
              interactive={false}
              borderBottom={!multipleConnected || (githubEnabled ?? true)}
              status={githubUsername ? `@${githubUsername}` : 'Connected'}
              isEnabled={multipleConnected ? (githubEnabled ?? true) : undefined}
              onToggle={
                multipleConnected
                  ? () => {
                      setConnectorTransitionsEnabled(true);
                      setGithubEnabled(v => !v);
                    }
                  : undefined
              }
            />
          )}

          {githubConnected && connectorPresetReady && (
            <ConnectorFieldsWrap
              open={!multipleConnected || (githubEnabled ?? true)}
              animate={connectorTransitionsEnabled}>
              <div className="connector-fields-group">
                {/* Repository + Branch */}
                <div className="create-issue-row create-issue-row--two-col">
                  <div className="create-issue-col create-issue-col--grow">
                    <SearchableSelect
                      label="Repository"
                      value={selectedRepo}
                      error={validationErrors.has('github-repo')}
                      onChange={repo => {
                        setSelectedRepo(repo);
                        setSelectedBranch('');
                        setBranches([]);
                        chrome.storage.local.set({ selectedRepo: repo, selectedBranch: '' });
                        clearValidationError('github-repo');
                      }}
                      options={[...repos].sort(localeSort).map(r => ({
                        value: r,
                        label: r.split('/')[1] ?? r,
                        searchText: r,
                      }))}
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

                {/* Labels + Assignee */}
                {selectedRepo && (
                  <div className="create-issue-row create-issue-row--two-col-wide">
                    <LabelSelect repo={selectedRepo} selected={selectedLabels} onChange={setSelectedLabels} />
                    <AssigneeSelect repo={selectedRepo} selected={selectedAssignee} onChange={setSelectedAssignee} />
                  </div>
                )}

                {/* Claude Code — inline, no status dot */}
                {selectedRepo &&
                  (autoFixAvailable && repoHasSecret === true && repoHasWorkflow === true ? (
                    <div
                      className="create-issue-autofix-inline"
                      role="switch"
                      aria-checked={autoFixChecked}
                      tabIndex={0}
                      onClick={() => setAutoFixChecked(v => !v)}
                      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setAutoFixChecked(v => !v)}>
                      <span className="create-issue-autofix-inline-label">Auto-fix with Claude Code</span>
                      <div className={`create-issue-toggle ${autoFixChecked ? 'create-issue-toggle--checked' : ''}`}>
                        <div className="create-issue-toggle-knob" />
                      </div>
                    </div>
                  ) : (
                    <p className="create-issue-autofix-nudge">
                      {!autoFixAvailable ? (
                        <>
                          Claude Code not configured ·{' '}
                          <button
                            type="button"
                            className="create-issue-autofix-nudge-link"
                            onClick={openAutofixOptions}>
                            Set up
                          </button>
                        </>
                      ) : repoHasSecret === null || repoHasWorkflow === null ? (
                        'Checking Claude Code…'
                      ) : (
                        <>
                          Repo needs Claude Code config ·{' '}
                          <button
                            type="button"
                            className="create-issue-autofix-nudge-link"
                            onClick={openAutofixOptions}>
                            Set up
                          </button>
                        </>
                      )}
                    </p>
                  ))}
              </div>
            </ConnectorFieldsWrap>
          )}

          {/* Jira row — only when connected. `borderTop` only when GitHub
              rendered above, otherwise the header's `border-bottom` is the
              divider and a borderTop here would double up. */}
          {jiraConnected && (
            <ConnectorRow
              name="Jira"
              dotTone="green"
              statusTone="secondary"
              chevronDirection="right"
              showChevron={false}
              interactive={false}
              borderTop={githubConnected}
              borderBottom={!multipleConnected || (jiraEnabled ?? true)}
              status={jiraDomain ? jiraDomain : 'Connected'}
              isEnabled={multipleConnected ? (jiraEnabled ?? true) : undefined}
              onToggle={
                multipleConnected
                  ? () => {
                      setConnectorTransitionsEnabled(true);
                      setJiraEnabled(v => !v);
                    }
                  : undefined
              }
            />
          )}

          {jiraConnected && connectorPresetReady ? (
            <ConnectorFieldsWrap
              open={!multipleConnected || (jiraEnabled ?? true)}
              animate={connectorTransitionsEnabled}>
              <div className="connector-fields-group">
                {/* Project */}
                <div className="create-issue-row create-issue-row--jira-top">
                  <div className="create-issue-col create-issue-col--grow create-issue-col--relative">
                    <JiraProjectSelect
                      selected={selectedJiraProject}
                      error={validationErrors.has('jira-project')}
                      onChange={key => {
                        setSelectedJiraProject(key);
                        setSelectedJiraEpic('');
                        setSelectedJiraIssue('');
                        chrome.storage.local.set({ selectedJiraProject: key });
                        clearValidationError('jira-project');
                      }}
                    />
                  </div>
                  {jiraMode === 'create' && (
                    <div className="create-issue-col create-issue-col--fixed">
                      <SearchableSelect
                        label="Type"
                        value={selectedIssueType}
                        onChange={setSelectedIssueType}
                        options={[...jiraIssueTypes]
                          .sort((a, b) => localeSort(a.name, b.name))
                          .map(t => ({
                            value: t.id,
                            label: t.name,
                          }))}
                        placeholder="Type"
                      />
                    </div>
                  )}
                </div>

                {/* Mode toggle (only when a project is picked) */}
                {selectedJiraProject && (
                  <div className="jira-mode-toggle" role="tablist" aria-label="Jira action">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={jiraMode === 'create'}
                      className={`jira-mode-toggle-btn ${jiraMode === 'create' ? 'jira-mode-toggle-btn--active' : ''}`}
                      onClick={() => setJiraMode('create')}>
                      New issue
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={jiraMode === 'comment'}
                      className={`jira-mode-toggle-btn ${jiraMode === 'comment' ? 'jira-mode-toggle-btn--active' : ''}`}
                      onClick={() => setJiraMode('comment')}>
                      Comment
                    </button>
                  </div>
                )}

                {/* Create-mode extras */}
                {jiraMode === 'create' && selectedJiraProject && (
                  <>
                    <div className="create-issue-row create-issue-row--jira-secondary">
                      <div className="create-issue-col create-issue-col--grow">
                        <SearchableSelect
                          label="Assignee"
                          value={selectedJiraAssignee}
                          onChange={setSelectedJiraAssignee}
                          options={[
                            { value: '', label: 'Unassigned' },
                            ...[...jiraAssignees]
                              .sort((a, b) => localeSort(a.displayName, b.displayName))
                              .map(a => ({ value: a.accountId, label: a.displayName })),
                          ]}
                          placeholder="Unassigned"
                        />
                      </div>
                      <div className="create-issue-col create-issue-col--fixed">
                        <SearchableSelect
                          label="Priority"
                          value={selectedJiraPriority}
                          onChange={setSelectedJiraPriority}
                          options={[...jiraPriorities]
                            .sort((a, b) => localeSort(a.name, b.name))
                            .map(p => ({
                              value: p.id,
                              label: p.name,
                            }))}
                          placeholder="Default"
                        />
                      </div>
                    </div>

                    <JiraEpicSelect
                      projectKey={selectedJiraProject}
                      selected={selectedJiraEpic}
                      onChange={setSelectedJiraEpic}
                    />
                  </>
                )}

                {/* Comment-mode: pick an existing ticket */}
                {jiraMode === 'comment' && selectedJiraProject && (
                  <JiraIssueSelect
                    projectKey={selectedJiraProject}
                    selected={selectedJiraIssue}
                    error={validationErrors.has('jira-issue')}
                    onChange={key => {
                      setSelectedJiraIssue(key);
                      clearValidationError('jira-issue');
                    }}
                  />
                )}
              </div>
            </ConnectorFieldsWrap>
          ) : null}

          {/* Productive row — only when connected. `borderTop` follows the
              same logic as Jira above. */}
          {productiveConnected && (
            <ConnectorRow
              name="Productive"
              dotTone="green"
              statusTone="secondary"
              chevronDirection="right"
              showChevron={false}
              interactive={false}
              borderTop={githubConnected || jiraConnected}
              borderBottom={!multipleConnected || (productiveEnabled ?? true)}
              status={productiveDisplayName || 'Connected'}
              isEnabled={multipleConnected ? (productiveEnabled ?? true) : undefined}
              onToggle={
                multipleConnected
                  ? () => {
                      setConnectorTransitionsEnabled(true);
                      setProductiveEnabled(v => !v);
                    }
                  : undefined
              }
            />
          )}

          {productiveConnected && connectorPresetReady ? (
            <ConnectorFieldsWrap
              open={!multipleConnected || (productiveEnabled ?? true)}
              animate={connectorTransitionsEnabled}>
              <div className="connector-fields-group">
                {/* Project + Task List */}
                <div className="create-issue-row create-issue-row--two-col">
                  <div className="create-issue-col create-issue-col--grow">
                    <ProductiveProjectSelect
                      selected={selectedProductiveProject}
                      error={validationErrors.has('productive-project')}
                      onChange={id => {
                        setSelectedProductiveProject(id);
                        setSelectedProductiveTaskList('');
                        setSelectedProductiveAssignee('');
                        chrome.storage.local.set({ selectedProductiveProject: id });
                        clearValidationError('productive-project');
                      }}
                    />
                  </div>
                  <div className="create-issue-col create-issue-col--grow">
                    <ProductiveTaskListSelect
                      projectId={selectedProductiveProject}
                      selected={selectedProductiveTaskList}
                      error={validationErrors.has('productive-tasklist')}
                      onChange={id => {
                        setSelectedProductiveTaskList(id);
                        chrome.storage.local.set({ selectedProductiveTaskList: id });
                        clearValidationError('productive-tasklist');
                      }}
                    />
                  </div>
                </div>

                {/* Assignee (only when people loaded) */}
                {productivePeople.length > 0 && (
                  <SearchableSelect
                    label="Assignee"
                    value={selectedProductiveAssignee}
                    onChange={setSelectedProductiveAssignee}
                    options={[
                      { value: '', label: 'No assignee' },
                      ...productivePeople.map(p => ({ value: p.id, label: p.displayName })),
                    ]}
                    placeholder="Select assignee..."
                  />
                )}
              </div>
            </ConnectorFieldsWrap>
          ) : null}
        </div>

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
                  <button
                    type="button"
                    className="create-issue-video-status-link"
                    onClick={e => {
                      // Open the recording in a separate popup window so
                      // the active tab AND the side panel stay focused —
                      // creating a new tab steals focus, and with the
                      // tab-scoped side panel the panel disappears for
                      // the new tab and the half-filled create-issue
                      // form gets lost on the way back. A standalone
                      // window is the only option that doesn't perturb
                      // tab/panel state. Direct video URLs play inline
                      // in Chrome's built-in viewer; if Chrome chooses
                      // to download it the user still has the form.
                      e.preventDefault();
                      const url = videoUploadStatus.videoUrl;
                      if (!url) return;
                      chrome.windows
                        .create({ url, type: 'popup', width: 960, height: 600, focused: true })
                        .catch(() => {
                          // Fallback: background tab in the same window.
                          chrome.tabs.create({ url, active: false }).catch(() => {});
                        });
                    }}>
                    Preview
                  </button>
                )}
              </div>
            )}
            {(githubSelected || jiraConnected || productiveConnected) &&
              !(jiraCommentMode && !githubSelected && !productiveSelected) && (
                <>
                  <label htmlFor="jira-title" className="create-issue-field-label">
                    Title <span className="create-issue-field-label-hint">(optional)</span>
                  </label>
                  <input
                    id="jira-title"
                    type="text"
                    placeholder="Issue title..."
                    value={jiraTitle}
                    onChange={e => setJiraTitle(e.target.value)}
                    className="create-issue-text-input"
                    style={{ marginBottom: 'var(--nope-space-md)' }}
                  />
                </>
              )}
            <label htmlFor="issue-description" className="create-issue-field-label">
              {jiraCommentMode ? 'Comment' : 'Description'}
            </label>
            {jiraCommentMode ? (
              <MentionInput
                projectKey={selectedJiraProject}
                segments={commentSegments}
                onChange={segs => {
                  setCommentSegments(segs);
                  setDescription(segmentsToText(segs));
                  if (segmentsToText(segs).trim()) clearValidationError('description');
                }}
                placeholder="Write a comment… type @ to mention someone"
              />
            ) : (
              <textarea
                id="issue-description"
                placeholder="Describe what happened, what you expected, and how to reproduce it..."
                value={description}
                onChange={e => {
                  setDescription(e.target.value);
                  // Clear the error as soon as the user starts typing
                  // anything non-empty — same UX the dropdowns use.
                  if (e.target.value.trim()) clearValidationError('description');
                }}
                className={`create-issue-description-input${
                  validationErrors.has('description') ? 'create-issue-description-input--error' : ''
                }`}
              />
            )}
          </div>

          {liveBrowserMetadata && (
            <section className="create-issue-environment">
              <div className="create-issue-environment-header">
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
                {jiraCommentMode && !githubSelected && !productiveSelected && (
                  <label className="create-issue-environment-opt-in">
                    <input
                      type="checkbox"
                      checked={commentIncludeEnvironment}
                      onChange={e => setCommentIncludeEnvironment(e.target.checked)}
                    />
                    <span>Include in comment</span>
                  </label>
                )}
              </div>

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

        {error && (
          <div className="create-issue-error-banner" role="alert">
            <span>
              {error.split(/(https?:\/\/[^\s]+)/g).map((seg, i) =>
                /^https?:\/\//.test(seg) ? (
                  <a key={i} href={seg} target="_blank" rel="noopener noreferrer" className="create-issue-error-link">
                    {seg}
                  </a>
                ) : (
                  <span key={i}>{seg}</span>
                ),
              )}
            </span>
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
            type="submit"
            disabled={isSubmitDisabled}
            className="btn btn-primary btn-full create-issue-submit-btn">
            {submitting
              ? jiraCommentMode && !githubSelected && !productiveSelected
                ? 'Commenting...'
                : 'Submitting...'
              : jiraCommentMode && !githubSelected && !productiveSelected
                ? 'Add comment'
                : 'Submit'}
          </button>
          <span className="create-issue-submit-hint" aria-hidden>
            Press <kbd>⌘</kbd> <kbd>↵</kbd> to submit
          </span>
        </div>
      </form>
    </main>
  );
}
