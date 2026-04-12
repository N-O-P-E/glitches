import { StatusDot } from '../components/StatusDot';
import { AccordionRow } from '@extension/ui';
import { forwardRef, useState, useEffect, useCallback } from 'react';
import type { AutoFixSettings } from '@extension/shared';
import type { CSSProperties } from 'react';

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

interface AutoFixCardProps {
  selectedRepos: string[];
  className?: string;
  style?: CSSProperties;
}

const AutoFixCard = forwardRef<HTMLElement, AutoFixCardProps>(({ selectedRepos, className, style }, ref) => {
  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [anthropicApiKeyMasked, setAnthropicApiKeyMasked] = useState('');
  const [anthropicKeyChanging, setAnthropicKeyChanging] = useState(false);
  const [anthropicKeyStatus, setAnthropicKeyStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_MODEL);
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

  // Load from storage
  useEffect(() => {
    chrome.storage.local.get(['autoFixSettings', 'yamlCopiedSnapshot'], result => {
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
    });
  }, []);

  // Check workflow/secret status per selected repo when auto-fix key is valid
  useEffect(() => {
    if (anthropicKeyStatus !== 'valid' || selectedRepos.length === 0) return;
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
          setRepoSecretStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
        },
      );
      chrome.runtime.sendMessage(
        { type: 'CHECK_REPO_WORKFLOW', payload: { repo } },
        (response: { success: boolean; exists?: boolean; current?: boolean }) => {
          setRepoWorkflowStatus(prev => ({ ...prev, [repo]: response?.success ? !!response.exists : false }));
          if (response?.success && response.exists) {
            setRepoWorkflowCurrentStatus(prev => ({ ...prev, [repo]: !!response.current }));
          }
        },
      );
    }
  }, [anthropicKeyStatus, selectedRepos]);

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

  const isConnected = anthropicKeyStatus === 'valid';
  const readyCount = isConnected
    ? selectedRepos.filter(
        r => repoSecretStatus[r] === true && repoWorkflowStatus[r] === true && repoWorkflowCurrentStatus[r] !== false,
      ).length
    : 0;
  const allReady = isConnected && selectedRepos.length > 0 && readyCount === selectedRepos.length;
  const isYamlStale =
    !!lastCopiedSnapshot &&
    (lastCopiedSnapshot.model !== selectedModel || lastCopiedSnapshot.systemPrompt !== systemPrompt);

  return (
    <section ref={ref} className={className} style={style}>
      <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        {/* Card header */}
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

        {/* Two-column body */}
        <div className="grid grid-cols-[1fr_1fr]">
          {/* LEFT: Configuration */}
          <div className="flex flex-col">
            <div className="flex flex-col gap-[var(--nope-space-lg)] p-[var(--nope-card-padding)]">
              {/* API Key */}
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
                        className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                        style={{
                          height: 32,
                          width: 32,
                          padding: 0,
                          borderRadius: 'var(--nope-input-radius)',
                          flexShrink: 0,
                          background: anthropicApiKey.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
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
                          {active && (
                            <div
                              className="pointer-events-none absolute inset-0"
                              style={{
                                background:
                                  'radial-gradient(circle at 50% 30%, rgba(91,108,247,0.12) 0%, transparent 70%)',
                              }}
                            />
                          )}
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

            {/* System Prompt accordion */}
            {isConnected && (
              <AccordionRow
                title="System Prompt"
                open={systemPromptOpen}
                onToggle={() => setSystemPromptOpen(o => !o)}
                badge={
                  systemPrompt !== DEFAULT_SYSTEM_PROMPT ? (
                    <span className="text-[10px]" style={{ color: 'var(--nope-accent-orange)' }}>
                      Modified
                    </span>
                  ) : undefined
                }>
                <textarea
                  value={systemPrompt}
                  onChange={e => setSystemPrompt(e.target.value)}
                  onBlur={saveAutoFixSettings}
                  placeholder="Instructions for Claude when fixing issues..."
                  className="border-border bg-bg-secondary text-text-primary w-full rounded-[var(--nope-input-radius)] border p-[var(--nope-space-md)] text-[11px] leading-relaxed outline-none transition-colors"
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
              </AccordionRow>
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
                            <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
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
                              status={isChecking ? 'orange' : isOutdated ? 'orange' : isReady ? 'green' : 'red'}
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
                                <div key={item.label} className="flex items-center gap-[var(--nope-space-sm)]">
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
                                      <circle cx="12" cy="12" r="7.25" stroke="currentColor" strokeWidth="1.5" />
                                    </svg>
                                  )}
                                  <span
                                    className="min-w-0 flex-1 truncate text-[10px]"
                                    style={{ color: 'var(--nope-text-secondary)' }}>
                                    {item.label}
                                    {item.outdated && (
                                      <span style={{ color: 'var(--nope-accent-orange)' }}> — outdated</span>
                                    )}
                                  </span>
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

            {/* How does this work? */}
            <AccordionRow title="How does this work?" open={howItWorksOpen} onToggle={() => setHowItWorksOpen(o => !o)}>
              <div className="space-y-[var(--nope-space-sm)]">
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
                    <span className="text-text-secondary text-[11px] leading-relaxed">{item.text}</span>
                  </div>
                ))}
              </div>
            </AccordionRow>
          </div>
        </div>
      </div>
    </section>
  );
});

AutoFixCard.displayName = 'AutoFixCard';

export type { AutoFixCardProps };
export { AutoFixCard };
