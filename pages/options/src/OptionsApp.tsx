import DotGridBackground from './components/DotGridBackground';
import StatusDot from './components/StatusDot';
import { useEffect, useState, useRef, useCallback } from 'react';
import type { AutoFixSettings } from '@extension/shared';

const MODELS = [
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6', desc: 'Latest & fast' },
  { id: 'claude-opus-4-6', label: 'Opus 4.6', desc: 'Most capable' },
  { id: 'claude-sonnet-4', label: 'Sonnet 4', desc: 'Fast & stable' },
  { id: 'claude-haiku-4-5', label: 'Haiku 4.5', desc: 'Cheapest' },
] as const;

const DEFAULT_MODEL = MODELS[0].id;

const DEFAULT_SYSTEM_PROMPT = `You fix visual issues reported via the Visual Issue Reporter Chrome extension.

The issue body follows this structure — read EVERY section before touching any code:

## Recording (optional)
A screen recording showing the bug in action. You cannot watch video, but note it exists and that the reporter's description likely describes what they recorded.

## Screenshot
An annotated screenshot: \`![Screenshot](<url>)\`. The URL is a private GitHub release asset — download it:
  curl -sL -H "Authorization: token $GITHUB_TOKEN" "<url>" -o /tmp/issue-screenshot.jpg
Then use the Read tool to view /tmp/issue-screenshot.jpg.

The reporter annotates using these tools, all sharing the same 8-color palette (purple, red, amber, green, blue, pink, white, black):
- **Selection rectangles** — dashed border with semi-transparent fill, drawn over the problem area
- **Freehand strokes** — hand-drawn lines or circles emphasizing something; stroke width (thin/medium/thick) indicates emphasis level
- **Text comments** — colored pill-shaped bubbles with typed text, placed near the problem
- **Pasted reference images** — comparison images the reporter dropped onto the screenshot

**Color semantics are critical:** annotations of the same color belong to the same problem or are explicitly connected. For example, a red selection rectangle + a red comment bubble are describing the same issue. Different colors mark separate, independent problems. Purple is the default color. When you see multiple colors, treat each color group as a distinct issue the reporter is calling out.

## Description
The reporter's free-text description of the problem. Read it carefully — it explains what is wrong and often points to exactly what needs fixing.

## Details
Structured metadata about the page:
- Page: the URL where the issue occurs
- Store / Environment: Shopify store name and environment (production, preview, etc.)
- Template: the Shopify template file in use
- Theme / Theme ID: the active theme name and ID
- Editor: a direct link to the Theme Editor section/block — use this to identify exactly which section or block to edit
- Viewport: browser viewport size at the time of capture
- Region: coordinates of the selected element (if the inspector tool was used)

## Environment
- Browser name, version, and engine
- OS and device type
- Screen resolution and pixel ratio
- Zoom level (if not 100%, visual sizing may appear different)
- Color scheme (light/dark — relevant for theme/color bugs)
- Language and connection type

## Console Errors (optional)
Browser console errors and warnings logged at the time of capture. Check these for JavaScript errors or failed network requests that may relate to the visual issue.

## HTML Snippet (optional)
The raw HTML of the affected element as captured from the live page. Use this to identify the exact CSS classes, data attributes, and DOM structure — cross-reference with the source files.

---

Steps:
1. Read the full issue body top to bottom — do not skip any section
2. Download and view the screenshot (see instructions above under Screenshot)
3. Note the video if present — the description will explain what it shows
4. Use Details (Editor URL, Theme, Template, Theme ID) to locate the exact Shopify section/block
5. Use the HTML Snippet to identify CSS classes and structure; find matching source files
6. Check Console Errors for related JS errors or failed requests
7. Consider Environment: zoom level, color scheme, viewport, and pixel ratio may be root causes
8. Create a minimal, targeted fix — touch only what is needed to resolve the reported issue
9. Open a PR with a clear title referencing the issue number

Do not refactor surrounding code. Do not add unrelated features. Fix only what was reported.`;

const buildWorkflowYaml = (systemPrompt: string, model: string): string => {
  const escaped = systemPrompt.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
  return `# visual-issue-reporter: v10
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]
  issues:
    types: [opened, assigned, labeled]
  pull_request_review:
    types: [submitted]

concurrency:
  group: claude-\${{ github.event.issue.number || github.event.pull_request.number || github.run_id }}-\${{ (github.event.comment.user.type == 'Bot' || github.event.sender.type == 'Bot') && 'bot' || 'human' }}\${{ github.event.label.name && format('-{0}', github.event.label.name) || '' }}
  cancel-in-progress: true

jobs:
  claude:
    if: |
      (github.event_name == 'issue_comment' && contains(github.event.comment.body, '@claude') && github.event.comment.user.type != 'Bot') ||
      (github.event_name == 'pull_request_review_comment' && contains(github.event.comment.body, '@claude') && github.event.comment.user.type != 'Bot') ||
      (github.event_name == 'pull_request_review' && contains(github.event.review.body, '@claude')) ||
      (github.event_name == 'issues' && github.event.action == 'labeled' && github.event.label.name == 'auto-fix' && github.event.sender.type != 'Bot') ||
      (github.event_name == 'issues' && (github.event.action == 'opened' || github.event.action == 'assigned') && (contains(github.event.issue.body, '@claude') || contains(github.event.issue.title, '@claude')))
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
      actions: read
    timeout-minutes: 30
    steps:
      - name: Checkout repository
        uses: actions/checkout@v6
        with:
          fetch-depth: 1

      - name: Clean up stale Claude branches for this issue
        if: github.event.issue.number != ''
        run: |
          git fetch origin --prune 2>/dev/null || true
          ISSUE_NUM="\${{ github.event.issue.number }}"
          git ls-remote --heads origin "claude/issue-\${ISSUE_NUM}-*" | awk '{print $2}' | sed 's|refs/heads/||' | while read -r branch; do
            echo "Deleting stale branch: $branch"
            git push origin --delete "$branch" 2>/dev/null || true
          done

      - name: Run Claude Code
        id: claude
        continue-on-error: true
        uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: \${{ secrets.ANTHROPIC_API_KEY }}
          label_trigger: auto-fix
          claude_args: |
            --model \${{ vars.CLAUDE_MODEL || '${model}' }}
            --append-system-prompt "${escaped}"
            --allowedTools "Edit,MultiEdit,Glob,Grep,LS,Read,Write,Bash(git add:*),Bash(git checkout:*),Bash(git commit:*),Bash(git diff:*),Bash(git log:*),Bash(git status:*),Bash(git branch:*),Bash(git switch:*),Bash(git push:*),Bash(git restore:*),Bash(npm run:*),Bash(npm install:*),Bash(pnpm run:*),Bash(pnpm install:*),Bash(npx:*),Bash(curl:*)"

      - name: Run Claude Code (fallback)
        id: claude_fallback
        if: steps.claude.outcome == 'failure'
        uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: \${{ secrets.ANTHROPIC_API_KEY }}
          label_trigger: auto-fix
          claude_args: |
            --model \${{ vars.CLAUDE_FALLBACK_MODEL || 'claude-haiku-4-5' }}
            --append-system-prompt "${escaped}"
            --allowedTools "Edit,MultiEdit,Glob,Grep,LS,Read,Write,Bash(git add:*),Bash(git checkout:*),Bash(git commit:*),Bash(git diff:*),Bash(git log:*),Bash(git status:*),Bash(git branch:*),Bash(git switch:*),Bash(git push:*),Bash(git restore:*),Bash(npm run:*),Bash(npm install:*),Bash(pnpm run:*),Bash(pnpm install:*),Bash(npx:*),Bash(curl:*)"
`;
};

const inlineCode = 'code-inline';

// ── Theme activation codes (same registry as side panel useTheme.ts) ─
const THEME_CODES: Record<string, { id: string; label: string }> = {
  askphillanything: { id: 'ask-phill', label: 'Ask Phill' },
  pushboundaries: { id: 'strix', label: 'Strix' },
};

// ── Shared SVG icons for token field actions ──────────────────────────
const IconEdit = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.75 19.25L9 18.25L18.2929 8.95711C18.6834 8.56658 18.6834 7.93342 18.2929 7.54289L16.4571 5.70711C16.0666 5.31658 15.4334 5.31658 15.0429 5.70711L5.75 15L4.75 19.25Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 7.75L6.59115 17.4233C6.68102 18.4568 7.54622 19.25 8.58363 19.25H15.4164C16.4538 19.25 17.319 18.4568 17.4088 17.4233L18.25 7.75M9.75 7.5V6.75C9.75 5.64543 10.6454 4.75 11.75 4.75H12.25C13.3546 4.75 14.25 5.64543 14.25 6.75V7.5M4.75 7.75H19.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// ── Multi-select picker with search ──────────────────────────────────

interface MultiPickerProps {
  items: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  loading?: boolean;
  placeholder?: string;
  renderLabel?: (item: string) => string;
}

const MultiPicker = ({
  items,
  selected,
  onChange,
  loading,
  placeholder = 'Search...',
  renderLabel,
}: MultiPickerProps) => {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const label = renderLabel ?? ((item: string) => item);
  const available = items.filter(i => !selected.includes(i));
  const filtered = search ? available.filter(i => label(i).toLowerCase().includes(search.toLowerCase())) : available;

  const add = (item: string) => {
    onChange([...selected, item]);
    setSearch('');
  };

  const remove = (item: string) => {
    onChange(selected.filter(s => s !== item));
  };

  return (
    <div ref={containerRef}>
      {/* Selected pills */}
      {selected.length > 0 && (
        <div className="mb-[var(--nope-space-sm)] flex flex-wrap gap-[var(--nope-space-xs)]">
          {selected.map((item, i) => (
            <span
              key={item}
              className="bg-bg-tertiary text-text-primary inline-flex max-w-full items-center gap-1.5 rounded-[var(--nope-radius-sm)] px-2 py-1 text-xs"
              style={{ minWidth: 0 }}>
              {i === 0 && (
                <span className="text-accent flex-shrink-0 text-[9px] font-semibold uppercase tracking-wider">
                  Default
                </span>
              )}
              <span className="truncate">{label(item)}</span>
              <button
                onClick={() => remove(item)}
                className="text-text-tertiary hover:text-text-primary -mr-0.5 cursor-pointer border-none bg-transparent p-0 transition-colors">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <div className="relative">
        <input
          type="text"
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={loading ? 'Loading...' : placeholder}
          disabled={loading}
          className="input w-full"
        />

        {/* Dropdown */}
        {open && filtered.length > 0 && (
          <div
            className="bg-bg-secondary absolute left-0 right-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-[var(--nope-radius-md)] border"
            style={{ borderColor: 'var(--nope-border-hover)', boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
            {filtered.slice(0, 20).map(item => (
              <button
                key={item}
                onClick={() => add(item)}
                className="text-text-primary hover:bg-bg-tertiary w-full cursor-pointer border-none bg-transparent px-[var(--nope-space-md)] py-2 text-left text-xs transition-colors"
                style={{ fontFamily: 'var(--nope-font-sans)' }}>
                {label(item)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ── Main app ─────────────────────────────────────────────────────────

export default function OptionsApp() {
  // GitHub state
  const [githubConnected, setGithubConnected] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');
  const [githubMaskedToken, setGithubMaskedToken] = useState('');
  const [githubKey, setGithubKey] = useState(0);
  const [changingGithubToken, setChangingGithubToken] = useState(false);
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [githubTokenError, setGithubTokenError] = useState('');
  const [githubTokenValidating, setGithubTokenValidating] = useState(false);
  const [allRepos, setAllRepos] = useState<string[]>([]);
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [reposLoading, setReposLoading] = useState(false);

  // Jira state
  const [jiraConnected, setJiraConnected] = useState(false);
  const [jiraDisplayName, setJiraDisplayName] = useState('');
  const [jiraMaskedToken, setJiraMaskedToken] = useState('');
  const [jiraKey, setJiraKey] = useState(0);
  const [changingJiraToken, setChangingJiraToken] = useState(false);
  const [jiraTokenInput, setJiraTokenInput] = useState('');
  const [jiraTokenError, setJiraTokenError] = useState('');
  const [jiraTokenValidating, setJiraTokenValidating] = useState(false);
  const [jiraDomain, setJiraDomain] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [allJiraProjects, setAllJiraProjects] = useState<Array<{ key: string; name: string }>>([]);
  const [selectedJiraProjects, setSelectedJiraProjects] = useState<string[]>([]);
  const [jiraProjectsLoading, setJiraProjectsLoading] = useState(false);

  // Auto-fix state
  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [anthropicApiKeyMasked, setAnthropicApiKeyMasked] = useState('');
  const [anthropicKeyChanging, setAnthropicKeyChanging] = useState(false);
  const [anthropicKeyStatus, setAnthropicKeyStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL);
  const [autoFixByDefault, setAutoFixByDefault] = useState(false);
  const [repoWorkflowStatus, setRepoWorkflowStatus] = useState<Record<string, boolean | null>>({});
  const [repoWorkflowCurrentStatus, setRepoWorkflowCurrentStatus] = useState<Record<string, boolean | null>>({});
  const [repoSecretStatus, setRepoSecretStatus] = useState<Record<string, boolean | null>>({});
  const [recheckingRepos, setRecheckingRepos] = useState<Set<string>>(new Set());
  const [keyCopied, setKeyCopied] = useState(false);
  const [yamlCopied, setYamlCopied] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [lastCopiedSnapshot, setLastCopiedSnapshot] = useState<{ model: string; systemPrompt: string } | null>(null);
  const [systemPromptOpen, setSystemPromptOpen] = useState(false);

  // Appearance / theme state
  const [baseTheme, setBaseTheme] = useState<'dark' | 'light'>('dark');
  const [activeBrandTheme, setActiveBrandTheme] = useState<string>('default');
  const [unlockedThemes, setUnlockedThemes] = useState<Array<{ id: string; label: string }>>([]);
  const [themeCode, setThemeCode] = useState('');
  const [themeCodeStatus, setThemeCodeStatus] = useState<'idle' | 'success' | 'error' | 'already'>('idle');
  const [companyCode, setCompanyCode] = useState('');

  // Section refs
  const githubRef = useRef<HTMLElement>(null);
  const jiraRef = useRef<HTMLElement>(null);
  const appearanceRef = useRef<HTMLElement>(null);
  const autofixRef = useRef<HTMLElement>(null);
  const aboutRef = useRef<HTMLElement>(null);

  const section = new URLSearchParams(window.location.search).get('section') ?? undefined;

  // Load settings
  useEffect(() => {
    chrome.storage.local.get(
      [
        'githubToken',
        'githubPat',
        'githubPatUser',
        'repoList',
        'selectedRepos',
        'selectedRepo',
        'jiraDomain',
        'jiraEmail',
        'jiraToken',
        'selectedJiraProjects',
        'selectedJiraProject',
        'jiraProjectList',
        'autoFixSettings',
        'theme',
        'extensionTheme',
        'unlockedThemes',
      ],
      result => {
        // Theme — set state AND ensure localStorage is in sync (for the inline script)
        const savedBrand = result.extensionTheme as string | undefined;
        const savedBase = result.theme as string | undefined;
        if (savedBrand && savedBrand !== 'default') {
          setActiveBrandTheme(savedBrand);
          // Inline script already applied data-theme; just sync localStorage
          localStorage.setItem('vir-theme', savedBrand);
        } else if (savedBase === 'light') {
          setBaseTheme('light');
          localStorage.setItem('vir-theme', 'light');
        } else {
          localStorage.removeItem('vir-theme');
        }
        if (Array.isArray(result.unlockedThemes)) {
          setUnlockedThemes(result.unlockedThemes as Array<{ id: string; label: string }>);
        }
        // Read from both key names — githubToken (onboarding) and githubPat (side panel / background)
        const ghToken = (result.githubToken ?? result.githubPat) as string | undefined;
        if (ghToken) {
          // Backfill both keys if only one exists
          if (!result.githubToken || !result.githubPat) {
            chrome.storage.local.set({ githubToken: ghToken, githubPat: ghToken });
          }
          setGithubConnected(true);
          setGithubMaskedToken(`${ghToken.slice(0, 4)}····${ghToken.slice(-4)}`);
          fetch('https://api.github.com/user', {
            headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json' },
          })
            .then(res => (res.ok ? res.json() : null))
            .then(user => {
              if (user) setGithubUsername(user.login);
            })
            .catch(() => {});
        }

        const repoList = (result.repoList as string[]) ?? [];
        if (repoList.length) setAllRepos(repoList);
        // Migrate from single selectedRepo to multi selectedRepos
        const multiRepos = result.selectedRepos as string[] | undefined;
        const singleRepo = result.selectedRepo as string | undefined;
        if (multiRepos && multiRepos.length > 0) {
          setSelectedRepos(multiRepos);
        } else if (singleRepo) {
          setSelectedRepos([singleRepo]);
        }

        const jd = result.jiraDomain as string | undefined;
        const je = result.jiraEmail as string | undefined;
        const jt = result.jiraToken as string | undefined;
        if (jd) setJiraDomain(jd);
        if (je) setJiraEmail(je);
        if (jd && jt) {
          setJiraConnected(true);
          setJiraMaskedToken(`${jt.slice(0, 4)}····${jt.slice(-4)}`);
          // Fetch display name
          fetch(`https://${jd}/rest/api/3/myself`, {
            headers: { Authorization: `Basic ${btoa(`${je}:${jt}`)}`, Accept: 'application/json' },
          })
            .then(res => (res.ok ? res.json() : null))
            .then(user => {
              if (user) setJiraDisplayName(user.displayName);
            })
            .catch(() => {});
        }

        const cachedProjects = result.jiraProjectList as Array<{ key: string; name: string }> | undefined;
        if (cachedProjects) setAllJiraProjects(cachedProjects);
        const multiProjects = result.selectedJiraProjects as string[] | undefined;
        const singleProject = result.selectedJiraProject as string | undefined;
        if (multiProjects && multiProjects.length > 0) {
          setSelectedJiraProjects(multiProjects);
        } else if (singleProject) {
          setSelectedJiraProjects([singleProject]);
        }

        const autoFix = result.autoFixSettings as AutoFixSettings | undefined;
        if (autoFix?.anthropicApiKey) {
          const k = autoFix.anthropicApiKey;
          setAnthropicApiKey(k);
          setAnthropicApiKeyMasked(`${k.slice(0, 7)}····${k.slice(-4)}`);
          setAnthropicKeyStatus('valid');
        }
        if (autoFix?.systemPrompt) setSystemPrompt(autoFix.systemPrompt);
        if (autoFix?.model) setSelectedModel(autoFix.model);
        if (autoFix?.autoFixByDefault) setAutoFixByDefault(true);

        if (result.yamlCopiedSnapshot) {
          setLastCopiedSnapshot(result.yamlCopiedSnapshot as { model: string; systemPrompt: string });
        }
      },
    );
  }, []);

  // Scroll to section
  useEffect(() => {
    if (!section) return;
    const refs: Record<string, React.RefObject<HTMLElement | null>> = {
      github: githubRef,
      token: githubRef,
      repos: githubRef,
      jira: jiraRef,
      theme: appearanceRef,
      appearance: appearanceRef,
      autofix: autofixRef,
      about: aboutRef,
    };
    const ref = refs[section];
    if (ref?.current) {
      setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }
  }, [section]);

  // Fetch repos when GitHub connected
  useEffect(() => {
    if (!githubConnected) return;
    setReposLoading(true);
    chrome.storage.local.get(['githubToken', 'githubPat'], result => {
      const token = (result.githubToken ?? result.githubPat) as string;
      if (!token) {
        setReposLoading(false);
        return;
      }
      fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      })
        .then(res => (res.ok ? res.json() : []))
        .then((data: Array<{ full_name: string }>) => {
          const names = data.map(r => r.full_name);
          setAllRepos(names);
          chrome.storage.local.set({ repoList: names });
          setReposLoading(false);
        })
        .catch(() => setReposLoading(false));
    });
  }, [githubConnected]);

  // Check workflow/secret status per selected repo when auto-fix key is valid
  useEffect(() => {
    if (anthropicKeyStatus !== 'valid' || selectedRepos.length === 0) return;
    // Only check repos in owner/repo format — short names can't be resolved by the background
    const checkable = selectedRepos.filter(r => r.includes('/'));
    if (checkable.length === 0) return;
    const nullState: Record<string, null> = Object.fromEntries(checkable.map(r => [r, null]));
    setRepoSecretStatus(nullState);
    setRepoWorkflowStatus(nullState);
    setRepoWorkflowCurrentStatus({});
    for (const repo of checkable) {
      chrome.runtime.sendMessage(
        { type: 'CHECK_REPO_SECRET', payload: { repo, secretName: 'ANTHROPIC_API_KEY' } },
        (response: { success: boolean; exists?: boolean }) => {
          // Always resolve — false on error so status doesn't stay "Checking…"
          setRepoSecretStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
        },
      );
      chrome.runtime.sendMessage(
        { type: 'CHECK_REPO_WORKFLOW', payload: { repo } },
        (response: { success: boolean; exists?: boolean; current?: boolean }) => {
          // Always resolve
          setRepoWorkflowStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
          if (response?.success && response.exists) {
            setRepoWorkflowCurrentStatus(prev => ({ ...prev, [repo]: !!response.current }));
          }
        },
      );
    }
  }, [anthropicKeyStatus, selectedRepos]);

  // Fetch Jira projects when connected
  useEffect(() => {
    if (!jiraConnected) return;
    setJiraProjectsLoading(true);
    chrome.runtime
      .sendMessage({ type: 'FETCH_JIRA_PROJECTS' })
      .then((response: { success: boolean; projects?: Array<{ key: string; name: string }> }) => {
        if (response?.success && response.projects) {
          setAllJiraProjects(response.projects);
          chrome.storage.local.set({ jiraProjectList: response.projects });
        }
        setJiraProjectsLoading(false);
      })
      .catch(() => setJiraProjectsLoading(false));
  }, [jiraConnected]);

  // -- Handlers --

  const handleGitHubConnect = useCallback(async (token: string) => {
    setGithubTokenValidating(true);
    setGithubTokenError('');
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const user = await res.json();
        // Save under both keys: githubToken (onboarding/options) and githubPat (background/side-panel)
        await chrome.storage.local.set({ githubToken: token, githubPat: token, githubPatUser: user.login });
        setGithubConnected(true);
        setGithubUsername(user.login);
        setGithubMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setChangingGithubToken(false);
        setGithubTokenInput('');
      } else {
        setGithubTokenError('Invalid or expired token');
      }
    } catch {
      setGithubTokenError('Connection failed');
    }
    setGithubTokenValidating(false);
  }, []);

  const handleGitHubDisconnect = () => {
    chrome.storage.local.remove([
      'githubToken',
      'githubPat',
      'githubPatUser',
      'repoList',
      'selectedRepo',
      'selectedRepos',
    ]);
    setGithubConnected(false);
    setGithubUsername('');
    setGithubMaskedToken('');
    setAllRepos([]);
    setSelectedRepos([]);
    setGithubKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  const handleReposChange = (repos: string[]) => {
    setSelectedRepos(repos);
    chrome.storage.local.set({ selectedRepos: repos, selectedRepo: repos[0] ?? '' });
  };

  const handleJiraConnect = useCallback(
    async (token: string) => {
      const trimmedDomain = jiraDomain
        .trim()
        .replace(/^https?:\/\//, '')
        .replace(/\/$/, '');
      const trimmedEmail = jiraEmail.trim();
      if (!trimmedDomain || !trimmedEmail) {
        setJiraTokenError('Enter your domain and email first');
        return;
      }
      setJiraTokenValidating(true);
      setJiraTokenError('');
      try {
        const res = await fetch(`https://${trimmedDomain}/rest/api/3/myself`, {
          headers: { Authorization: `Basic ${btoa(`${trimmedEmail}:${token}`)}`, Accept: 'application/json' },
        });
        if (res.ok) {
          const user = await res.json();
          await chrome.storage.local.set({ jiraDomain: trimmedDomain, jiraEmail: trimmedEmail, jiraToken: token });
          setJiraConnected(true);
          setJiraDisplayName(user.displayName);
          setJiraMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
          setChangingJiraToken(false);
          setJiraTokenInput('');
        } else {
          setJiraTokenError('Authentication failed');
        }
      } catch {
        setJiraTokenError('Connection failed');
      }
      setJiraTokenValidating(false);
    },
    [jiraDomain, jiraEmail],
  );

  const handleJiraDisconnect = () => {
    chrome.storage.local.remove([
      'jiraDomain',
      'jiraEmail',
      'jiraToken',
      'selectedJiraProject',
      'selectedJiraProjects',
      'jiraProjectList',
    ]);
    setJiraConnected(false);
    setJiraDisplayName('');
    setJiraMaskedToken('');
    setJiraDomain('');
    setJiraEmail('');
    setAllJiraProjects([]);
    setSelectedJiraProjects([]);
    setJiraKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  const handleJiraProjectsChange = (projects: string[]) => {
    setSelectedJiraProjects(projects);
    chrome.storage.local.set({ selectedJiraProjects: projects, selectedJiraProject: projects[0] ?? '' });
  };

  const saveAutoFixSettings = useCallback(() => {
    const settings: AutoFixSettings = {
      enabled: !!anthropicApiKey.trim(),
      anthropicApiKey: anthropicApiKey || undefined,
      systemPrompt: systemPrompt !== DEFAULT_SYSTEM_PROMPT ? systemPrompt : undefined,
      model: selectedModel !== DEFAULT_MODEL ? selectedModel : undefined,
      autoFixByDefault: autoFixByDefault || undefined,
    };
    chrome.storage.local.set({ autoFixSettings: settings });
  }, [anthropicApiKey, systemPrompt, selectedModel, autoFixByDefault]);

  const validateAnthropicKey = useCallback(async () => {
    if (!anthropicApiKey.trim()) return;
    setAnthropicKeyStatus('validating');
    try {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': anthropicApiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
      });
      if (res.ok) {
        const k = anthropicApiKey.trim();
        setAnthropicKeyStatus('valid');
        setAnthropicApiKeyMasked(`${k.slice(0, 7)}····${k.slice(-4)}`);
        setAnthropicKeyChanging(false);
        const settings: AutoFixSettings = {
          enabled: true,
          anthropicApiKey: k,
          systemPrompt: systemPrompt !== DEFAULT_SYSTEM_PROMPT ? systemPrompt : undefined,
          model: selectedModel !== DEFAULT_MODEL ? selectedModel : undefined,
          autoFixByDefault: autoFixByDefault || undefined,
        };
        chrome.storage.local.set({ autoFixSettings: settings });
      } else {
        setAnthropicKeyStatus('invalid');
      }
    } catch {
      setAnthropicKeyStatus('invalid');
    }
  }, [anthropicApiKey, systemPrompt, selectedModel, autoFixByDefault]);

  const disconnectAnthropicKey = useCallback(() => {
    setAnthropicApiKey('');
    setAnthropicApiKeyMasked('');
    setAnthropicKeyStatus('idle');
    setAnthropicKeyChanging(false);
    chrome.storage.local.set({ autoFixSettings: { enabled: false } });
  }, []);

  const recheckRepo = (repo: string) => {
    if (!repo.includes('/')) return;
    // Track spinner: clear once both checks respond
    setRecheckingRepos(prev => new Set([...prev, repo]));
    let done = 0;
    const onDone = () => {
      done++;
      if (done === 2)
        setRecheckingRepos(prev => {
          const n = new Set(prev);
          n.delete(repo);
          return n;
        });
    };
    setRepoSecretStatus(prev => ({ ...prev, [repo]: null }));
    setRepoWorkflowStatus(prev => ({ ...prev, [repo]: null }));
    setRepoWorkflowCurrentStatus(prev => {
      const n = { ...prev };
      delete n[repo];
      return n;
    });
    chrome.runtime.sendMessage(
      { type: 'CHECK_REPO_SECRET', payload: { repo, secretName: 'ANTHROPIC_API_KEY' } },
      (response: { success: boolean; exists?: boolean }) => {
        setRepoSecretStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
        onDone();
      },
    );
    chrome.runtime.sendMessage(
      { type: 'CHECK_REPO_WORKFLOW', payload: { repo } },
      (response: { success: boolean; exists?: boolean; current?: boolean }) => {
        setRepoWorkflowStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
        if (response?.success && response.exists) {
          setRepoWorkflowCurrentStatus(prev => ({ ...prev, [repo]: !!response.current }));
        }
        onDone();
      },
    );
  };

  // Theme handlers
  const applyTheme = (themeId: string) => {
    if (themeId === 'light') {
      setBaseTheme('light');
      setActiveBrandTheme('default');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('vir-theme', 'light');
      chrome.storage.local.set({ theme: 'light', extensionTheme: 'default' });
    } else if (themeId === 'dark') {
      setBaseTheme('dark');
      setActiveBrandTheme('default');
      document.documentElement.removeAttribute('data-theme');
      localStorage.removeItem('vir-theme');
      chrome.storage.local.set({ theme: 'dark', extensionTheme: 'default' });
    } else {
      setActiveBrandTheme(themeId);
      document.documentElement.setAttribute('data-theme', themeId);
      localStorage.setItem('vir-theme', themeId);
      chrome.storage.local.set({ extensionTheme: themeId });
    }
  };

  const handleActivateThemeCode = () => {
    const normalized = themeCode.trim().toLowerCase();
    const match = THEME_CODES[normalized];
    if (!match) {
      setThemeCodeStatus('error');
      return;
    }
    const already = unlockedThemes.find(t => t.id === match.id);
    if (already) {
      setThemeCodeStatus('already');
      return;
    }
    const updated = [...unlockedThemes, match];
    setUnlockedThemes(updated);
    chrome.storage.local.set({ unlockedThemes: updated });
    // Auto-switch to the newly unlocked theme
    applyTheme(match.id);
    setThemeCodeStatus('success');
    setThemeCode('');
    setTimeout(() => setThemeCodeStatus('idle'), 3000);
  };

  const handleRemoveTheme = (id: string) => {
    const updated = unlockedThemes.filter(t => t.id !== id);
    setUnlockedThemes(updated);
    chrome.storage.local.set({ unlockedThemes: updated });
    if (activeBrandTheme === id) applyTheme('dark');
  };

  const activeThemeId = activeBrandTheme !== 'default' ? activeBrandTheme : baseTheme === 'light' ? 'light' : 'dark';

  const jiraProjectLabel = (key: string) => {
    const p = allJiraProjects.find(proj => proj.key === key);
    return p ? `${p.name} (${p.key})` : key;
  };

  const version = chrome.runtime.getManifest().version;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <div className="relative z-[1] mx-auto max-w-5xl px-6 py-12">
        {/* Page header */}
        <div className="fade-slide-in mb-[var(--nope-space-2xl)] flex flex-col items-center text-center">
          <div
            className="border-border bg-bg-secondary mb-[var(--nope-space-lg)] flex h-10 w-10 items-center justify-center rounded-[var(--nope-radius-md)]"
            style={{ borderWidth: 1 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-text-primary">
              <path
                d="M7.878 5.21415L7.17474 5.05186C6.58003 4.91462 5.95657 5.09343 5.525 5.525C5.09343 5.95657 4.91462 6.58003 5.05186 7.17474L5.21415 7.878C5.40122 8.6886 5.06696 9.53036 4.37477 9.99182L3.51965 10.5619C3.03881 10.8825 2.75 11.4221 2.75 12C2.75 12.5779 3.03881 13.1175 3.51965 13.4381L4.37477 14.0082C5.06696 14.4696 5.40122 15.3114 5.21415 16.122L5.05186 16.8253C4.91462 17.42 5.09343 18.0434 5.525 18.475C5.95657 18.9066 6.58003 19.0854 7.17474 18.9481L7.878 18.7858C8.6886 18.5988 9.53036 18.933 9.99182 19.6252L10.5619 20.4804C10.8825 20.9612 11.4221 21.25 12 21.25C12.5779 21.25 13.1175 20.9612 13.4381 20.4804L14.0082 19.6252C14.4696 18.933 15.3114 18.5988 16.122 18.7858L16.8253 18.9481C17.42 19.0854 18.0434 18.9066 18.475 18.475C18.9066 18.0434 19.0854 17.42 18.9481 16.8253L18.7858 16.122C18.5988 15.3114 18.933 14.4696 19.6252 14.0082L20.4804 13.4381C20.9612 13.1175 21.25 12.5779 21.25 12C21.25 11.4221 20.9612 10.8825 20.4804 10.5619L19.6252 9.99182C18.933 9.53036 18.5988 8.6886 18.7858 7.878L18.9481 7.17473C19.0854 6.58003 18.9066 5.95657 18.475 5.525C18.0434 5.09343 17.42 4.91462 16.8253 5.05186L16.122 5.21415C15.3114 5.40122 14.4696 5.06696 14.0082 4.37477L13.4381 3.51965C13.1175 3.03881 12.5779 2.75 12 2.75C11.4221 2.75 10.8825 3.03881 10.5619 3.51965L9.99182 4.37477C9.53036 5.06696 8.6886 5.40122 7.878 5.21415Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M14.75 12C14.75 13.5188 13.5188 14.75 12 14.75C10.4812 14.75 9.25 13.5188 9.25 12C9.25 10.4812 10.4812 9.25 12 9.25C13.5188 9.25 14.75 10.4812 14.75 12Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
            Manage your connections, appearance, and preferences.
          </p>
        </div>

        {/* Two-column grid */}
        <div className="fade-slide-in grid grid-cols-3 items-start gap-[var(--nope-space-xl)]">
          {/* ═══════════════════════════════════════
             GitHub
             ═══════════════════════════════════════ */}
          <section ref={githubRef} key={githubKey}>
            <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
              {/* Header */}
              <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                <StatusDot status={githubConnected ? 'green' : 'red'} />

                <span className="text-text-primary text-sm font-medium">GitHub</span>
                <span className="text-text-tertiary ml-auto text-xs">
                  {githubConnected ? `@${githubUsername} · repo scope` : 'Not connected'}
                </span>
              </div>

              {/* Token row */}
              <div className="p-[var(--nope-card-padding)]">
                <span className="text-text-primary mb-0.5 block text-xs font-medium">Personal Access Token</span>
                <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px] leading-relaxed">
                  Used to create issues and upload screenshots.{' '}
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo&description=Visual+Issue+Reporter"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline-offset-2 hover:underline">
                    Create a classic token with repo scope
                  </a>
                  .
                </span>
                <div>
                  <div className="flex gap-[var(--nope-space-sm)]">
                    <input
                      type={githubConnected && !changingGithubToken ? 'text' : 'password'}
                      value={githubConnected && !changingGithubToken ? githubMaskedToken : githubTokenInput}
                      onChange={e => {
                        setGithubTokenInput(e.target.value);
                        if (githubTokenError) setGithubTokenError('');
                      }}
                      onKeyDown={e => e.key === 'Enter' && !githubConnected && handleGitHubConnect(githubTokenInput)}
                      placeholder="ghp_xxxxxxxxxxxx"
                      disabled={(githubConnected && !changingGithubToken) || githubTokenValidating}
                      className="input flex-1"
                      style={
                        githubTokenError
                          ? { borderColor: 'var(--nope-input-border-error)' }
                          : githubConnected && !changingGithubToken
                            ? { opacity: 1 }
                            : undefined
                      }
                    />
                    {githubConnected && !changingGithubToken ? (
                      <>
                        <button
                          onClick={() => setChangingGithubToken(true)}
                          title="Change token"
                          className="btn btn-secondary flex items-center justify-center"
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            background: 'var(--nope-input-bg)',
                          }}>
                          <IconEdit />
                        </button>
                        <button
                          onClick={handleGitHubDisconnect}
                          title="Remove token"
                          className="btn btn-secondary flex items-center justify-center"
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            color: 'var(--nope-accent-red)',
                          }}>
                          <IconTrash />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleGitHubConnect(githubTokenInput)}
                          disabled={githubTokenValidating || !githubTokenInput.trim()}
                          title="Save token"
                          className={`flex cursor-pointer items-center justify-center disabled:cursor-not-allowed`}
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            background: githubTokenInput.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                            border: githubTokenInput.trim() ? 'none' : '1px solid var(--nope-input-border)',
                            color: githubTokenInput.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                          }}>
                          {githubTokenValidating ? (
                            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                          ) : (
                            <IconCheck />
                          )}
                        </button>
                        {changingGithubToken && (
                          <button
                            onClick={() => {
                              setChangingGithubToken(false);
                              setGithubTokenInput('');
                              setGithubTokenError('');
                            }}
                            title="Cancel"
                            className="btn btn-secondary flex items-center justify-center"
                            style={{
                              height: 32,
                              width: 32,
                              padding: 0,
                              borderRadius: 'var(--nope-input-radius)',
                              flexShrink: 0,
                            }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                              <path
                                d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                            </svg>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {githubTokenError && (
                    <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                      <StatusDot status="red" />
                      <span className="text-accent-red text-xs">{githubTokenError}</span>
                    </div>
                  )}
                  {!githubConnected && (
                    <button
                      onClick={() => {
                        const el = document.getElementById('github-help');
                        if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
                      }}
                      className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] hover:underline">
                      Need help?
                    </button>
                  )}
                  <div
                    id="github-help"
                    className="text-text-tertiary mt-[var(--nope-space-md)] space-y-1.5 text-xs"
                    style={{ display: 'none' }}>
                    <ol className="list-inside list-decimal space-y-1">
                      <li>
                        Open{' '}
                        <a
                          href="https://github.com/settings/tokens"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent underline underline-offset-2">
                          github.com/settings/tokens
                        </a>
                      </li>
                      <li>
                        Click <span className={inlineCode}>Generate new token</span> &rarr;{' '}
                        <span className={inlineCode}>Classic</span>
                      </li>
                      <li>
                        Select the <span className={inlineCode}>repo</span> scope
                      </li>
                      <li>
                        Copy the token starting with <span className={inlineCode}>ghp_</span>
                      </li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Repositories */}
              {githubConnected && (
                <div className="border-border border-t p-[var(--nope-card-padding)]">
                  <span className="text-text-primary mb-0.5 block text-xs font-medium">Repositories</span>
                  <MultiPicker
                    items={allRepos}
                    selected={selectedRepos}
                    onChange={handleReposChange}
                    loading={reposLoading}
                    placeholder="Search repositories..."
                  />
                </div>
              )}
            </div>
          </section>

          {/* ═══════════════════════════════════════
             Jira
             ═══════════════════════════════════════ */}
          <section ref={jiraRef} key={`jira-${jiraKey}`}>
            <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
              {/* Header */}
              <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                <StatusDot status={jiraConnected ? 'green' : 'red'} />

                <span className="text-text-primary text-sm font-medium">Jira</span>
                <span className="text-text-tertiary ml-auto text-xs">
                  {jiraConnected
                    ? jiraDisplayName
                      ? `${jiraDisplayName} · ${jiraDomain}`
                      : jiraDomain
                    : 'Not connected'}
                </span>
              </div>

              {/* Domain & email — always visible and editable */}
              <div className="border-border grid grid-cols-2 gap-[var(--nope-space-md)] border-b p-[var(--nope-card-padding)]">
                <div>
                  <label htmlFor="settings-jira-domain" className="text-text-primary mb-0.5 block text-xs font-medium">
                    Domain
                  </label>
                  <input
                    id="settings-jira-domain"
                    type="text"
                    value={jiraDomain}
                    onChange={e => setJiraDomain(e.target.value)}
                    onBlur={() => {
                      if (jiraConnected && jiraDomain.trim())
                        chrome.storage.local.set({
                          jiraDomain: jiraDomain
                            .trim()
                            .replace(/^https?:\/\//, '')
                            .replace(/\/$/, ''),
                        });
                    }}
                    placeholder="yourteam.atlassian.net"
                    className="input w-full"
                  />
                </div>
                <div>
                  <label htmlFor="settings-jira-email" className="text-text-primary mb-0.5 block text-xs font-medium">
                    Email
                  </label>
                  <input
                    id="settings-jira-email"
                    type="email"
                    value={jiraEmail}
                    onChange={e => setJiraEmail(e.target.value)}
                    onBlur={() => {
                      if (jiraConnected && jiraEmail.trim()) chrome.storage.local.set({ jiraEmail: jiraEmail.trim() });
                    }}
                    placeholder="you@company.com"
                    className="input w-full"
                  />
                </div>
              </div>

              {/* Token row */}
              <div className="p-[var(--nope-card-padding)]">
                <span className="text-text-primary mb-0.5 block text-xs font-medium">API Token</span>
                <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px] leading-relaxed">
                  Used to create and manage Jira tickets.{' '}
                  <a
                    href="https://id.atlassian.com/manage/api-tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent underline-offset-2 hover:underline">
                    Create an API token at id.atlassian.com
                  </a>
                  .
                </span>
                <div>
                  <div className="flex gap-[var(--nope-space-sm)]">
                    <input
                      type={jiraConnected && !changingJiraToken ? 'text' : 'password'}
                      value={jiraConnected && !changingJiraToken ? jiraMaskedToken : jiraTokenInput}
                      onChange={e => {
                        setJiraTokenInput(e.target.value);
                        if (jiraTokenError) setJiraTokenError('');
                      }}
                      onKeyDown={e => e.key === 'Enter' && !jiraConnected && handleJiraConnect(jiraTokenInput)}
                      placeholder="Your Jira API token"
                      disabled={(jiraConnected && !changingJiraToken) || jiraTokenValidating}
                      className="input flex-1"
                      style={
                        jiraTokenError
                          ? { borderColor: 'var(--nope-input-border-error)' }
                          : jiraConnected && !changingJiraToken
                            ? { opacity: 1 }
                            : undefined
                      }
                    />
                    {jiraConnected && !changingJiraToken ? (
                      <>
                        <button
                          onClick={() => setChangingJiraToken(true)}
                          title="Change token"
                          className="btn btn-secondary flex items-center justify-center"
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            background: 'var(--nope-input-bg)',
                          }}>
                          <IconEdit />
                        </button>
                        <button
                          onClick={handleJiraDisconnect}
                          title="Remove token"
                          className="btn btn-secondary flex items-center justify-center"
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            color: 'var(--nope-accent-red)',
                          }}>
                          <IconTrash />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleJiraConnect(jiraTokenInput)}
                          disabled={jiraTokenValidating || !jiraTokenInput.trim()}
                          title="Save token"
                          className={`flex cursor-pointer items-center justify-center disabled:cursor-not-allowed`}
                          style={{
                            height: 32,
                            width: 32,
                            padding: 0,
                            borderRadius: 'var(--nope-input-radius)',
                            flexShrink: 0,
                            background: jiraTokenInput.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                            border: jiraTokenInput.trim() ? 'none' : '1px solid var(--nope-input-border)',
                            color: jiraTokenInput.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                          }}>
                          {jiraTokenValidating ? (
                            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                          ) : (
                            <IconCheck />
                          )}
                        </button>
                        {changingJiraToken && (
                          <button
                            onClick={() => {
                              setChangingJiraToken(false);
                              setJiraTokenInput('');
                              setJiraTokenError('');
                            }}
                            title="Cancel"
                            className="btn btn-secondary flex items-center justify-center"
                            style={{
                              height: 32,
                              width: 32,
                              padding: 0,
                              borderRadius: 'var(--nope-input-radius)',
                              flexShrink: 0,
                            }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                              <path
                                d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                            </svg>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {jiraTokenError && (
                    <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                      <StatusDot status="red" />
                      <span className="text-accent-red text-xs">{jiraTokenError}</span>
                    </div>
                  )}
                  {!jiraConnected && (
                    <button
                      onClick={() => {
                        const el = document.getElementById('jira-help');
                        if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
                      }}
                      className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] hover:underline">
                      Need help?
                    </button>
                  )}
                  <div
                    id="jira-help"
                    className="text-text-tertiary mt-[var(--nope-space-md)] space-y-1.5 text-xs"
                    style={{ display: 'none' }}>
                    <ol className="list-inside list-decimal space-y-1">
                      <li>
                        Open{' '}
                        <a
                          href="https://id.atlassian.com/manage/api-tokens"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent underline underline-offset-2">
                          id.atlassian.com/manage/api-tokens
                        </a>
                      </li>
                      <li>
                        Click <span className={inlineCode}>Create API token</span>
                      </li>
                      <li>Copy the generated token</li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Projects */}
              {jiraConnected && (
                <div className="border-border border-t p-[var(--nope-card-padding)]">
                  <span className="text-text-primary mb-0.5 block text-xs font-medium">Projects</span>
                  <MultiPicker
                    items={allJiraProjects.map(p => p.key)}
                    selected={selectedJiraProjects}
                    onChange={handleJiraProjectsChange}
                    loading={jiraProjectsLoading}
                    placeholder="Search projects..."
                    renderLabel={jiraProjectLabel}
                  />
                </div>
              )}
            </div>
          </section>

          {/* ═══════════════════════════════════════
             Theme
             ═══════════════════════════════════════ */}
          <section ref={appearanceRef}>
            <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
              <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                <span className="text-text-primary text-sm font-medium">Theme</span>
              </div>
              <div className="p-[var(--nope-card-padding)]">
                <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-[11px] leading-relaxed">
                  Switch between dark and light mode, or unlock a branded theme.
                </span>
                <div className="mb-[var(--nope-space-lg)] flex flex-wrap gap-[var(--nope-space-sm)]">
                  {/* Base themes */}
                  {[
                    {
                      id: 'dark',
                      label: 'Dark',
                      icon: (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M18.25 15.749C14.316 15.749 11.126 12.388 11.126 8.249C11.126 6.464 11.726 4.824 12.728 3.5C8.124 3.842 4.5 7.67 4.5 12.324C4.5 17.192 8.396 21.124 13.22 21.124C16.543 21.124 19.432 19.282 20.994 16.568C20.148 16.225 19.224 15.749 18.25 15.749Z"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ),
                    },
                    {
                      id: 'light',
                      label: 'Light',
                      icon: (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                          <circle cx="12" cy="12" r="5.25" stroke="currentColor" strokeWidth="1.5" />
                          <path
                            d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      ),
                    },
                  ].map(t => {
                    const active = activeThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => applyTheme(t.id)}
                        className="relative flex cursor-pointer items-center gap-[var(--nope-space-sm)] overflow-hidden rounded-[var(--nope-radius-lg)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                        style={{
                          background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                          borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-border)',
                          boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                          color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                        }}>
                        {active && (
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'radial-gradient(circle at 50% 50%, rgba(91,108,247,0.08) 0%, transparent 70%)',
                            }}
                          />
                        )}
                        <span className="relative z-[1]">{t.icon}</span>
                        <span className="relative z-[1] text-xs font-medium">{t.label}</span>
                      </button>
                    );
                  })}

                  {/* Unlocked branded themes */}
                  {unlockedThemes.map(t => {
                    const active = activeThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => applyTheme(t.id)}
                        className="relative flex cursor-pointer items-center gap-[var(--nope-space-sm)] overflow-hidden rounded-[var(--nope-radius-lg)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] transition-all"
                        style={{
                          background: active ? 'var(--nope-bg)' : 'var(--nope-bg-secondary)',
                          borderColor: active ? 'var(--nope-accent-50)' : 'var(--nope-accent-15)',
                          boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                          color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                        }}>
                        {active && (
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'radial-gradient(circle at 50% 50%, rgba(91,108,247,0.08) 0%, transparent 70%)',
                            }}
                          />
                        )}
                        <span
                          className="relative z-[1] h-2.5 w-2.5 flex-shrink-0 rounded-full"
                          style={{ background: 'var(--nope-accent)' }}
                        />
                        <span className="relative z-[1] text-xs font-medium">{t.label}</span>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            handleRemoveTheme(t.id);
                          }}
                          aria-label={`Remove ${t.label} theme`}
                          className="relative z-[1] -mr-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-none bg-transparent transition-colors hover:bg-[rgba(255,255,255,0.1)]">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                            <path
                              d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                      </button>
                    );
                  })}
                </div>

                {/* Branded theme code input */}
                <div className="border-border border-t pt-[var(--nope-space-lg)]">
                  <span className="text-text-tertiary mb-[var(--nope-space-sm)] block text-[11px] leading-relaxed">
                    Unlock a branded theme with an activation code.{' '}
                    <a
                      href="mailto:makemytheme@studionope.nl?subject=Custom%20theme%20request%20%E2%80%94%20Visual%20Issue%20Reporter"
                      className="text-accent underline-offset-2 hover:underline">
                      Request your own
                    </a>
                    .
                  </span>
                  <div className="flex gap-[var(--nope-space-sm)]">
                    <input
                      type="text"
                      value={themeCode}
                      onChange={e => {
                        setThemeCode(e.target.value);
                        if (themeCodeStatus !== 'idle') setThemeCodeStatus('idle');
                      }}
                      onKeyDown={e => e.key === 'Enter' && handleActivateThemeCode()}
                      placeholder="Enter activation code"
                      className="input flex-1"
                      style={
                        themeCodeStatus === 'error' ? { borderColor: 'var(--nope-input-border-error)' } : undefined
                      }
                    />
                    <button
                      onClick={handleActivateThemeCode}
                      disabled={!themeCode.trim()}
                      title="Activate"
                      className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                      style={{
                        height: 32,
                        width: 32,
                        padding: 0,
                        flexShrink: 0,
                        borderRadius: 'var(--nope-input-radius)',
                        background: themeCode.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                        border: themeCode.trim() ? 'none' : '1px solid var(--nope-input-border)',
                        color: themeCode.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                      }}>
                      <IconCheck />
                    </button>
                  </div>
                  {themeCodeStatus === 'error' && (
                    <span className="text-accent-red mt-[var(--nope-space-sm)] block text-[11px]">
                      Invalid code — check for typos or contact your administrator.
                    </span>
                  )}
                  {themeCodeStatus === 'already' && (
                    <span
                      className="mt-[var(--nope-space-sm)] block text-[11px]"
                      style={{ color: 'var(--nope-accent-orange)' }}>
                      This theme is already unlocked.
                    </span>
                  )}
                  {themeCodeStatus === 'success' && (
                    <span
                      className="mt-[var(--nope-space-sm)] block text-[11px]"
                      style={{ color: 'var(--nope-accent-green)' }}>
                      Theme unlocked and activated.
                    </span>
                  )}
                  {unlockedThemes.length > 0 && (
                    <div className="mt-[var(--nope-space-sm)] space-y-[var(--nope-space-sm)]">
                      {unlockedThemes.map(t => (
                        <div
                          key={t.id}
                          className="border-border flex items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-input-radius)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)]"
                          style={{ background: 'var(--nope-bg-secondary)' }}>
                          <span
                            className="h-2 w-2 flex-shrink-0 rounded-full"
                            style={{ background: 'var(--nope-accent)' }}
                          />
                          <span className="text-text-primary flex-1 text-xs font-medium">{t.label}</span>
                          <button
                            onClick={() => handleRemoveTheme(t.id)}
                            className="text-text-tertiary hover:text-accent-red cursor-pointer border-none bg-transparent text-[10px] transition-colors">
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* ═══════════════════════════════════════
             Auto-fix with Claude Code — full width
             ═══════════════════════════════════════ */}
          <section ref={autofixRef} className="col-span-2" style={{ gridColumn: 'span 2' }}>
            {(() => {
              const isConnected = anthropicKeyStatus === 'valid';
              const readyCount = isConnected
                ? selectedRepos.filter(
                    r =>
                      repoSecretStatus[r] === true &&
                      repoWorkflowStatus[r] === true &&
                      repoWorkflowCurrentStatus[r] !== false,
                  ).length
                : 0;
              const allReady = isConnected && selectedRepos.length > 0 && readyCount === selectedRepos.length;
              const isYamlStale =
                !!lastCopiedSnapshot &&
                (lastCopiedSnapshot.model !== selectedModel || lastCopiedSnapshot.systemPrompt !== systemPrompt);

              return (
                <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
                  {/* ── Card header ── */}
                  <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                    <StatusDot status={allReady ? 'green' : isConnected ? 'orange' : 'red'} />

                    <span className="text-text-primary text-sm font-medium">Auto-fix with Claude Code</span>
                    {!isConnected && <span className="text-text-tertiary ml-auto text-xs">Not connected</span>}
                    {isConnected && allReady && (
                      <div className="ml-auto flex items-center gap-[var(--nope-space-sm)]">
                        <span className="text-text-tertiary text-xs">Enable by default</span>
                        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
                        <div
                          onClick={() => {
                            const newVal = !autoFixByDefault;
                            setAutoFixByDefault(newVal);
                            chrome.storage.local.set({
                              autoFixSettings: {
                                enabled: true,
                                anthropicApiKey: anthropicApiKey || undefined,
                                systemPrompt: systemPrompt !== DEFAULT_SYSTEM_PROMPT ? systemPrompt : undefined,
                                model: selectedModel !== DEFAULT_MODEL ? selectedModel : undefined,
                                autoFixByDefault: newVal || undefined,
                              },
                            });
                          }}
                          className="relative h-5 w-9 flex-shrink-0 cursor-pointer rounded-full"
                          style={{
                            background: autoFixByDefault ? 'var(--nope-accent)' : 'var(--nope-border-hover)',
                            transition: 'background var(--nope-duration-fast) var(--nope-ease-out-cubic)',
                          }}>
                          <div
                            className="absolute top-0.5 h-4 w-4 rounded-full bg-white"
                            style={{
                              left: autoFixByDefault ? 18 : 2,
                              transition: 'left var(--nope-duration-fast) var(--nope-ease-out-cubic)',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Two-column body ── */}
                  <div className="grid grid-cols-[1fr_1fr]">
                    {/* LEFT: Configuration */}
                    <div className="flex flex-col">
                      <div className="flex flex-col gap-[var(--nope-space-lg)] p-[var(--nope-card-padding)]">
                        {/* API Key — same pattern as PAT / Jira token */}
                        <div>
                          <span className="text-text-primary mb-0.5 block text-xs font-medium">Anthropic API Key</span>
                          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px]">
                            Required to run Claude Code.{' '}
                            <a
                              href="https://console.anthropic.com/settings/keys"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent underline-offset-2 hover:underline">
                              Create a key at console.anthropic.com
                            </a>
                            .
                          </span>

                          <div className="flex gap-[var(--nope-space-sm)]">
                            <input
                              type={isConnected && !anthropicKeyChanging ? 'text' : 'password'}
                              value={isConnected && !anthropicKeyChanging ? anthropicApiKeyMasked : anthropicApiKey}
                              onChange={e => {
                                setAnthropicApiKey(e.target.value);
                                setAnthropicKeyStatus('idle');
                              }}
                              onKeyDown={e => {
                                if (e.key === 'Enter' && !isConnected) void validateAnthropicKey();
                              }}
                              placeholder="sk-ant-..."
                              disabled={(isConnected && !anthropicKeyChanging) || anthropicKeyStatus === 'validating'}
                              className="input flex-1"
                              style={isConnected && !anthropicKeyChanging ? { opacity: 1 } : undefined}
                            />
                            {isConnected && !anthropicKeyChanging ? (
                              <>
                                <button
                                  onClick={() => {
                                    setAnthropicKeyChanging(true);
                                    setAnthropicApiKey('');
                                  }}
                                  title="Change key"
                                  className="btn btn-secondary flex items-center justify-center"
                                  style={{
                                    height: 32,
                                    width: 32,
                                    padding: 0,
                                    borderRadius: 'var(--nope-input-radius)',
                                    flexShrink: 0,
                                    background: 'var(--nope-input-bg)',
                                  }}>
                                  <IconEdit />
                                </button>
                                <button
                                  onClick={disconnectAnthropicKey}
                                  title="Remove key"
                                  className="btn btn-secondary flex items-center justify-center"
                                  style={{
                                    height: 32,
                                    width: 32,
                                    padding: 0,
                                    borderRadius: 'var(--nope-input-radius)',
                                    flexShrink: 0,
                                    color: 'var(--nope-accent-red)',
                                  }}>
                                  <IconTrash />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => void validateAnthropicKey()}
                                  disabled={anthropicKeyStatus === 'validating' || !anthropicApiKey.trim()}
                                  title="Validate key"
                                  className={`flex cursor-pointer items-center justify-center disabled:cursor-not-allowed`}
                                  style={{
                                    height: 32,
                                    width: 32,
                                    padding: 0,
                                    borderRadius: 'var(--nope-input-radius)',
                                    flexShrink: 0,
                                    background: anthropicApiKey.trim()
                                      ? 'var(--nope-text-primary)'
                                      : 'var(--nope-input-bg)',
                                    border: anthropicApiKey.trim() ? 'none' : '1px solid var(--nope-input-border)',
                                    color: anthropicApiKey.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                                  }}>
                                  {anthropicKeyStatus === 'validating' ? (
                                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                                  ) : (
                                    <IconCheck />
                                  )}
                                </button>
                                {anthropicKeyChanging && (
                                  <button
                                    onClick={() => {
                                      setAnthropicKeyChanging(false);
                                      setAnthropicApiKey('');
                                      setAnthropicKeyStatus('valid');
                                    }}
                                    title="Cancel"
                                    className="btn btn-secondary flex items-center justify-center"
                                    style={{
                                      height: 32,
                                      width: 32,
                                      padding: 0,
                                      borderRadius: 'var(--nope-input-radius)',
                                      flexShrink: 0,
                                    }}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                                      <path
                                        d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                      />
                                    </svg>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                          {anthropicKeyStatus === 'invalid' && (
                            <span className="text-accent-red mt-[var(--nope-space-sm)] block text-[11px]">
                              Invalid API key — check and try again.
                            </span>
                          )}
                        </div>

                        {/* Model — only when connected */}
                        {isConnected && (
                          <div>
                            <span className="text-text-primary mb-0.5 block text-xs font-medium">Model</span>
                            <div className="grid grid-cols-2 gap-[var(--nope-space-sm)]">
                              {MODELS.map(m => {
                                const active = selectedModel === m.id;
                                return (
                                  <button
                                    key={m.id}
                                    onClick={() => {
                                      setSelectedModel(m.id);
                                      setTimeout(saveAutoFixSettings, 0);
                                    }}
                                    className="relative cursor-pointer overflow-hidden rounded-[var(--nope-radius-xl)] text-center"
                                    style={{
                                      background: 'var(--nope-bg)',
                                      border: `1px solid ${active ? 'var(--nope-accent-50)' : 'var(--nope-accent-15)'}`,
                                      boxShadow: active ? 'var(--nope-card-active-glow)' : 'none',
                                      padding: 'var(--nope-space-xl) var(--nope-space-md)',
                                      transition: `border-color var(--nope-duration-normal) var(--nope-ease-out-cubic), box-shadow var(--nope-duration-slow) var(--nope-ease-out-cubic)`,
                                    }}>
                                    {/* Glow overlay when active */}
                                    {active && (
                                      <div
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                          background:
                                            'radial-gradient(circle at 50% 30%, rgba(91,108,247,0.12) 0%, transparent 70%)',
                                        }}
                                      />
                                    )}
                                    {/* Checkmark */}
                                    <div
                                      className="absolute flex h-5 w-5 items-center justify-center rounded-full"
                                      style={{
                                        right: 'var(--nope-card-checkbox-inset)',
                                        top: 'var(--nope-card-checkbox-inset)',
                                        background: active ? 'var(--nope-accent)' : 'transparent',
                                        border: active ? 'none' : '1px solid var(--nope-accent-15)',
                                        boxShadow: active ? '0 0 10px var(--nope-accent-50)' : 'none',
                                        transition: `all var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
                                      }}>
                                      {active && (
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                                          <path
                                            d="M4.75 12.75L10 18.25L19.25 5.75"
                                            stroke="white"
                                            strokeWidth="2.5"
                                            strokeLinecap="round"
                                          />
                                        </svg>
                                      )}
                                    </div>
                                    {/* Label */}
                                    <div
                                      className="relative z-[1] text-xs font-medium"
                                      style={{
                                        color: active ? 'var(--nope-text-primary)' : 'var(--nope-text-secondary)',
                                      }}>
                                      {m.label.replace('Claude ', '')}
                                    </div>
                                    <div
                                      className="relative z-[1] mt-0.5 text-[11px]"
                                      style={{ color: 'var(--nope-text-tertiary)' }}>
                                      {m.desc}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* System Prompt — full-width border-top section at bottom of left column */}
                      {isConnected && (
                        <div className="border-border border-t">
                          <button
                            onClick={() => setSystemPromptOpen(o => !o)}
                            className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-[var(--nope-card-padding)] text-left transition-colors hover:bg-[var(--nope-bg-secondary)]">
                            <span className="text-text-primary text-xs font-medium">System Prompt</span>
                            <div className="flex items-center gap-[var(--nope-space-sm)]">
                              {systemPrompt !== DEFAULT_SYSTEM_PROMPT && (
                                <span className="text-[10px]" style={{ color: 'var(--nope-accent-orange)' }}>
                                  Modified
                                </span>
                              )}
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                className="text-text-tertiary flex-shrink-0"
                                style={{
                                  transform: systemPromptOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                  transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
                                }}>
                                <path
                                  d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </div>
                          </button>
                          {systemPromptOpen && (
                            <div className="border-border border-t px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)]">
                              <textarea
                                value={systemPrompt}
                                onChange={e => setSystemPrompt(e.target.value)}
                                onBlur={saveAutoFixSettings}
                                placeholder="Instructions for Claude when fixing issues..."
                                className="border-border bg-bg-secondary text-text-primary mt-[var(--nope-space-md)] w-full rounded-[var(--nope-input-radius)] border p-[var(--nope-space-md)] text-[11px] leading-relaxed outline-none transition-colors"
                                style={{ minHeight: 180, resize: 'vertical', fontFamily: 'var(--nope-font-mono)' }}
                              />
                              <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-md)]">
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(systemPrompt);
                                    setPromptCopied(true);
                                    setTimeout(() => setPromptCopied(false), 2000);
                                  }}
                                  className="cursor-pointer border-none bg-transparent text-[10px] transition-colors hover:underline"
                                  style={{
                                    color: promptCopied ? 'var(--nope-accent-green)' : 'var(--nope-text-tertiary)',
                                  }}>
                                  {promptCopied ? 'Copied!' : 'Copy & paste'}
                                </button>
                                <button
                                  onClick={() => {
                                    setSystemPrompt(DEFAULT_SYSTEM_PROMPT);
                                    setTimeout(saveAutoFixSettings, 0);
                                  }}
                                  className="text-text-tertiary hover:text-text-secondary cursor-pointer border-none bg-transparent text-[10px] transition-colors hover:underline">
                                  Reset to default
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* RIGHT: Repository setup */}
                    <div className="border-border flex flex-col border-l">
                      <div className="p-[var(--nope-card-padding)]">
                        <div className="mb-[var(--nope-space-md)]">
                          <span className="text-text-primary mb-0.5 block text-xs font-medium">Repository setup</span>
                          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px] leading-relaxed">
                            Each repo needs the API key as a secret and a workflow file to trigger Claude Code fixes.
                          </span>
                        </div>

                        {(!isConnected || selectedRepos.length === 0) && (
                          <div className="space-y-[var(--nope-space-xs)]">
                            {[
                              { done: isConnected, label: 'Anthropic API key' },
                              { done: selectedRepos.length > 0, label: 'GitHub connector & repositories' },
                            ]
                              .filter(item => !item.done)
                              .map(item => (
                                <div key={item.label} className="flex items-center gap-[var(--nope-space-sm)]">
                                  {!item.done && (
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      style={{ color: 'var(--nope-text-tertiary)', flexShrink: 0 }}>
                                      <circle cx="12" cy="12" r="7.25" stroke="currentColor" strokeWidth="1.5" />
                                    </svg>
                                  )}
                                  <span className="text-text-secondary text-[11px]">{item.label}</span>
                                </div>
                              ))}
                          </div>
                        )}
                        {isConnected && selectedRepos.length > 0 && (
                          <>
                            {/* Copy buttons */}
                            <div className="mb-[var(--nope-space-sm)] flex gap-[var(--nope-space-sm)]">
                              {[
                                {
                                  id: 'api-key',
                                  label: keyCopied ? 'Copied!' : 'Copy API key',
                                  copied: keyCopied,
                                  stale: false,
                                  onClick: () => {
                                    navigator.clipboard.writeText(anthropicApiKey);
                                    setKeyCopied(true);
                                    setTimeout(() => setKeyCopied(false), 2000);
                                  },
                                  icon: (
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                                      <path
                                        d="M15.25 4.75H17.25C18.3546 4.75 19.25 5.64543 19.25 6.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H8.75M15.25 4.75V6.25C15.25 6.80228 14.8023 7.25 14.25 7.25H9.75C9.19772 7.25 8.75 6.80228 8.75 6.25V4.75M15.25 4.75C15.25 3.64543 14.3546 2.75 13.25 2.75H10.75C9.64543 2.75 8.75 3.64543 8.75 4.75"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="square"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  ),
                                },
                                {
                                  id: 'yaml',
                                  label: yamlCopied ? 'Copied!' : isYamlStale ? 'Re-copy YAML' : 'Copy YAML',
                                  copied: yamlCopied,
                                  stale: isYamlStale,
                                  onClick: () => {
                                    const yaml = buildWorkflowYaml(systemPrompt, selectedModel);
                                    navigator.clipboard.writeText(yaml);
                                    const snapshot = { model: selectedModel, systemPrompt };
                                    setLastCopiedSnapshot(snapshot);
                                    chrome.storage.local.set({ yamlCopiedSnapshot: snapshot });
                                    setYamlCopied(true);
                                    setTimeout(() => setYamlCopied(false), 2000);
                                  },
                                  icon: (
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                                      <path
                                        d="M15.25 4.75H17.25C18.3546 4.75 19.25 5.64543 19.25 6.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H8.75M15.25 4.75V6.25C15.25 6.80228 14.8023 7.25 14.25 7.25H9.75C9.19772 7.25 8.75 6.80228 8.75 6.25V4.75M15.25 4.75C15.25 3.64543 14.3546 2.75 13.25 2.75H10.75C9.64543 2.75 8.75 3.64543 8.75 4.75"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="square"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  ),
                                },
                              ].map(btn => (
                                <button
                                  key={btn.id}
                                  onClick={btn.onClick}
                                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--nope-input-radius)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)] text-[11px] font-medium transition-all hover:opacity-80"
                                  style={{
                                    background: btn.copied ? 'var(--nope-accent-green-10)' : 'var(--nope-bg-secondary)',
                                    borderColor: btn.copied
                                      ? 'var(--nope-accent-green)'
                                      : btn.stale
                                        ? 'var(--nope-accent-orange)'
                                        : 'var(--nope-border)',
                                    color: btn.copied
                                      ? 'var(--nope-accent-green)'
                                      : btn.stale
                                        ? 'var(--nope-accent-orange)'
                                        : 'var(--nope-text-primary)',
                                  }}>
                                  {btn.copied ? (
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                                      <path
                                        d="M5 13l4 4L19 7"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                      />
                                    </svg>
                                  ) : (
                                    btn.icon
                                  )}
                                  {btn.label}
                                </button>
                              ))}
                            </div>

                            {/* Repo rows */}
                            <div className="space-y-[var(--nope-space-sm)]">
                              {selectedRepos.map(repo => {
                                const hasOrgPrefix = repo.includes('/');
                                const hasSecret = repoSecretStatus[repo];
                                const hasWorkflow = repoWorkflowStatus[repo];
                                const isCurrent = repoWorkflowCurrentStatus[repo];
                                const isOutdated = hasWorkflow === true && isCurrent === false;
                                const isReady = hasSecret === true && hasWorkflow === true && isCurrent !== false;
                                const isChecking = hasOrgPrefix && hasSecret === null && hasWorkflow === null;
                                const repoShort = repo.split('/')[1] ?? repo;

                                return (
                                  <div
                                    key={repo}
                                    className="overflow-hidden rounded-[var(--nope-input-radius)] border"
                                    style={{
                                      background: 'var(--nope-bg-secondary)',
                                      borderColor: isReady
                                        ? 'var(--nope-border)'
                                        : isOutdated
                                          ? 'var(--nope-accent-orange)'
                                          : 'var(--nope-border)',
                                    }}>
                                    {/* Repo header row */}
                                    <div className="flex items-center gap-[var(--nope-space-sm)] px-[var(--nope-space-md)] py-[var(--nope-space-sm)]">
                                      <StatusDot
                                        status={
                                          isChecking ? 'orange' : isOutdated ? 'orange' : isReady ? 'green' : 'red'
                                        }
                                        size={7}
                                      />
                                      <span
                                        className="min-w-0 flex-1 truncate text-xs font-medium"
                                        style={{ color: 'var(--nope-text-primary)' }}
                                        title={repo}>
                                        {repoShort}
                                      </span>
                                      {!hasOrgPrefix && (
                                        <span
                                          className="text-text-tertiary flex-shrink-0 text-[10px]"
                                          style={{ color: 'var(--nope-accent-orange)' }}>
                                          Needs owner/repo format
                                        </span>
                                      )}
                                      {hasOrgPrefix && (
                                        <button
                                          onClick={() => !recheckingRepos.has(repo) && recheckRepo(repo)}
                                          disabled={recheckingRepos.has(repo) || isChecking}
                                          className="flex-shrink-0 cursor-pointer border-none bg-transparent text-[10px] transition-all disabled:cursor-default"
                                          style={{
                                            color:
                                              recheckingRepos.has(repo) || isChecking
                                                ? 'var(--nope-text-tertiary)'
                                                : 'var(--nope-text-tertiary)',
                                          }}>
                                          {recheckingRepos.has(repo) || isChecking ? (
                                            <div className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                                          ) : (
                                            <span className="hover:text-text-secondary hover:underline">Re-check</span>
                                          )}
                                        </button>
                                      )}
                                    </div>

                                    {/* Sub-rows — only when not fully ready */}
                                    {!isChecking && !isReady && (
                                      <div
                                        className="border-border space-y-[var(--nope-space-xs)] border-t px-[var(--nope-space-md)] py-[var(--nope-space-sm)]"
                                        style={{ background: 'var(--nope-bg)' }}>
                                        {[
                                          {
                                            label: 'ANTHROPIC_API_KEY secret',
                                            done: hasSecret === true,
                                            href: `https://github.com/${repo}/settings/secrets/actions/new?secret_name=ANTHROPIC_API_KEY`,
                                            outdated: false,
                                          },
                                          {
                                            label: 'Workflow file',
                                            done: hasWorkflow === true && !isOutdated,
                                            href: `https://github.com/${repo}/new/main?filename=.github/workflows/visual-issue-claude-fix.yml`,
                                            outdated: isOutdated,
                                          },
                                        ].map(item => (
                                          <div
                                            key={item.label}
                                            className="flex items-center gap-[var(--nope-space-sm)]">
                                            {/* State icon */}
                                            {item.done ? (
                                              <svg
                                                width="12"
                                                height="12"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                className="flex-shrink-0"
                                                style={{ color: 'var(--nope-accent-green)' }}>
                                                <path
                                                  d="M5.75 12.75L9.25 16.25L18.25 7.75"
                                                  stroke="currentColor"
                                                  strokeWidth="2"
                                                  strokeLinecap="round"
                                                  strokeLinejoin="round"
                                                />
                                              </svg>
                                            ) : item.outdated ? (
                                              <svg
                                                width="12"
                                                height="12"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                className="flex-shrink-0"
                                                style={{ color: 'var(--nope-accent-orange)' }}>
                                                <path
                                                  d="M12 9.75V13.25M12 16.25V16.26M10.284 4.298L3.19 16.725C2.456 18.016 3.39 19.625 4.906 19.625H19.094C20.61 19.625 21.544 18.016 20.81 16.725L13.716 4.298C12.979 3.002 11.021 3.002 10.284 4.298Z"
                                                  stroke="currentColor"
                                                  strokeWidth="1.5"
                                                  strokeLinecap="round"
                                                />
                                              </svg>
                                            ) : (
                                              <svg
                                                width="12"
                                                height="12"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                className="flex-shrink-0"
                                                style={{ color: 'var(--nope-text-tertiary)' }}>
                                                <circle
                                                  cx="12"
                                                  cy="12"
                                                  r="7.25"
                                                  stroke="currentColor"
                                                  strokeWidth="1.5"
                                                />
                                              </svg>
                                            )}

                                            {/* Label */}
                                            <span
                                              className="min-w-0 flex-1 truncate text-[10px]"
                                              style={{ color: 'var(--nope-text-secondary)' }}>
                                              {item.label}
                                              {item.outdated && (
                                                <span style={{ color: 'var(--nope-accent-orange)' }}> — outdated</span>
                                              )}
                                            </span>

                                            {/* Action */}
                                            {!item.done && !item.outdated && (
                                              <a
                                                href={item.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-accent flex-shrink-0 text-[10px] no-underline hover:underline">
                                                Add →
                                              </a>
                                            )}
                                            {item.outdated && (
                                              <span
                                                className="flex-shrink-0 text-[10px]"
                                                style={{ color: 'var(--nope-accent-orange)' }}>
                                                Re-copy YAML
                                              </span>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>

                      {/* How does this work? — full-width border-t section */}
                      <div className="border-border border-t">
                        <button
                          onClick={() => setHowItWorksOpen(o => !o)}
                          className="flex w-full cursor-pointer items-center justify-between border-none bg-transparent p-[var(--nope-card-padding)] text-left transition-colors hover:bg-[var(--nope-bg-secondary)]">
                          <span className="text-text-primary text-xs font-medium">How does this work?</span>
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            className="text-text-tertiary flex-shrink-0"
                            style={{
                              transform: howItWorksOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: `transform var(--nope-duration-normal) var(--nope-ease-out-cubic)`,
                            }}>
                            <path
                              d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                        {howItWorksOpen && (
                          <div className="border-border space-y-[var(--nope-space-sm)] border-t px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pt-[var(--nope-space-md)]">
                            {[
                              {
                                step: '1',
                                text: 'When you create an issue with auto-fix enabled, VIR adds the auto-fix label to the GitHub issue.',
                              },
                              {
                                step: '2',
                                text: 'The GitHub Actions workflow detects the label and triggers a Claude Code run using your Anthropic API key.',
                              },
                              {
                                step: '3',
                                text: 'Claude Code reads the issue — screenshot, description, HTML snippet — and creates a fix PR with targeted code changes.',
                              },
                              {
                                step: '4',
                                text: 'Each fix uses tokens from your Anthropic API key. Sonnet 4.6 is recommended for speed and quality.',
                              },
                            ].map(item => (
                              <div key={item.step} className="flex gap-[var(--nope-space-sm)]">
                                <span
                                  className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full text-[9px] font-semibold"
                                  style={{ background: 'var(--nope-accent)', color: '#fff' }}>
                                  {item.step}
                                </span>
                                <span className="text-text-tertiary text-[11px] leading-relaxed">{item.text}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* ═══════════════════════════════════════
             Workspace
             ═══════════════════════════════════════ */}
          <section>
            <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
              <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                <span className="text-text-primary text-sm font-medium">Workspace</span>
              </div>
              <div className="p-[var(--nope-card-padding)]">
                <span className="text-text-primary mb-0.5 block text-xs font-medium">Company workspace</span>
                <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px]">
                  Join a managed workspace. Connectors and settings will be handled by your company — no individual API
                  keys needed.
                </span>
                <div className="flex gap-[var(--nope-space-sm)]">
                  <input
                    type="text"
                    value={companyCode}
                    onChange={e => setCompanyCode(e.target.value)}
                    onKeyDown={e =>
                      e.key === 'Enter' && companyCode.trim() && alert('Company workspace feature coming soon.')
                    }
                    placeholder="Enter company code"
                    className="input flex-1"
                  />
                  <button
                    onClick={() => companyCode.trim() && alert('Company workspace feature coming soon.')}
                    disabled={!companyCode.trim()}
                    title="Connect"
                    className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                    style={{
                      height: 32,
                      width: 32,
                      padding: 0,
                      flexShrink: 0,
                      borderRadius: 'var(--nope-input-radius)',
                      background: companyCode.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                      border: companyCode.trim() ? 'none' : '1px solid var(--nope-input-border)',
                      color: companyCode.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                    }}>
                    <IconCheck />
                  </button>
                </div>
                <span className="text-text-tertiary mt-[var(--nope-space-sm)] block text-[11px]">
                  Contact your company administrator to get a workspace code.
                </span>
              </div>
            </div>
          </section>

          {/* ═══════════════════════════════════════
             About
             ═══════════════════════════════════════ */}
          <section ref={aboutRef} className="col-span-3">
            <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
              <div className="flex items-center justify-between p-[var(--nope-card-padding)]">
                <span className="text-text-primary text-sm font-medium">Visual Issue Reporter</span>
                <div className="flex items-center gap-[var(--nope-space-md)]">
                  <a
                    href="https://studionope.nl"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-tertiary text-xs hover:underline">
                    Studio N.O.P.E.
                  </a>
                  <span className="text-text-tertiary text-xs">v{version}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
