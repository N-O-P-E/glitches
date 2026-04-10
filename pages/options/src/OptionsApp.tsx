import DotGridBackground from './components/DotGridBackground';
import StatusDot from './components/StatusDot';
import ThemeToggle from './components/ThemeToggle';
import { useEffect, useState, useRef, useCallback } from 'react';

const inlineCode = 'code-inline';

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
              className="bg-bg-tertiary text-text-primary inline-flex max-w-full items-center gap-1.5 truncate rounded-[var(--nope-radius-sm)] px-2 py-1 text-xs">
              {i === 0 && (
                <span className="text-accent text-[9px] font-semibold uppercase tracking-wider">Default</span>
              )}
              {label(item)}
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
  const [autoFixSaved, setAutoFixSaved] = useState(false);
  const [autoFixEditing, setAutoFixEditing] = useState(false);
  const [autoFixMasked, setAutoFixMasked] = useState('');
  const [autoFixByDefault, setAutoFixByDefault] = useState(false);
  const [repoWorkflowStatus, setRepoWorkflowStatus] = useState<
    Record<string, 'checking' | 'installed' | 'outdated' | 'missing'>
  >({});
  const [repoSecretStatus, setRepoSecretStatus] = useState<Record<string, 'checking' | 'set' | 'missing'>>({});
  const [installingWorkflow, setInstallingWorkflow] = useState<string | null>(null);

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
      ],
      result => {
        const ghToken = result.githubToken as string | undefined;
        if (ghToken) {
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

        const autoFix = result.autoFixSettings as { anthropicApiKey?: string; autoFixByDefault?: boolean } | undefined;
        if (autoFix?.autoFixByDefault) setAutoFixByDefault(true);
        if (autoFix?.anthropicApiKey) {
          const key = autoFix.anthropicApiKey;
          setAutoFixSaved(true);
          setAutoFixMasked(`${key.slice(0, 7)}····${key.slice(-4)}`);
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
    chrome.storage.local.get('githubToken', result => {
      const token = result.githubToken as string;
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

  // Check workflow/secret status per selected repo when auto-fix is enabled
  useEffect(() => {
    if (!autoFixSaved || selectedRepos.length === 0) return;
    for (const repo of selectedRepos) {
      setRepoWorkflowStatus(prev => ({ ...prev, [repo]: 'checking' }));
      setRepoSecretStatus(prev => ({ ...prev, [repo]: 'checking' }));
      chrome.runtime
        .sendMessage({ type: 'CHECK_REPO_WORKFLOW', payload: { repo } })
        .then((res: { success: boolean; exists?: boolean; current?: boolean }) => {
          setRepoWorkflowStatus(prev => ({
            ...prev,
            [repo]: res.success && res.exists ? (res.current ? 'installed' : 'outdated') : 'missing',
          }));
        })
        .catch(() => setRepoWorkflowStatus(prev => ({ ...prev, [repo]: 'missing' })));
      chrome.runtime
        .sendMessage({ type: 'CHECK_REPO_SECRET', payload: { repo, secretName: 'ANTHROPIC_API_KEY' } })
        .then((res: { success: boolean; exists?: boolean }) => {
          setRepoSecretStatus(prev => ({ ...prev, [repo]: res.success && res.exists ? 'set' : 'missing' }));
        })
        .catch(() => setRepoSecretStatus(prev => ({ ...prev, [repo]: 'missing' })));
    }
  }, [autoFixSaved, selectedRepos]);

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
        await chrome.storage.local.set({ githubToken: token });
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
    chrome.storage.local.remove(['githubToken', 'repoList', 'selectedRepo', 'selectedRepos']);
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

  const handleAutoFixSave = () => {
    const key = anthropicApiKey.trim();
    if (!key) return;
    chrome.storage.local.get('autoFixSettings', result => {
      const current = (result.autoFixSettings as Record<string, unknown>) ?? {};
      chrome.storage.local.set({
        autoFixSettings: { ...current, enabled: true, anthropicApiKey: key },
      });
    });
    setAutoFixSaved(true);
    setAutoFixEditing(false);
    setAutoFixMasked(`${key.slice(0, 7)}····${key.slice(-4)}`);
    setAnthropicApiKey('');
  };

  const handleInstallWorkflow = async (repo: string) => {
    setInstallingWorkflow(repo);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'ENSURE_AUTO_FIX_WORKFLOW',
        payload: { repo },
      })) as { success: boolean; error?: string };
      if (res.success) {
        setRepoWorkflowStatus(prev => ({ ...prev, [repo]: 'installed' }));
      }
    } catch {
      // ignore
    }
    setInstallingWorkflow(null);
  };

  const handleAutoFixByDefaultToggle = (checked: boolean) => {
    setAutoFixByDefault(checked);
    chrome.storage.local.get('autoFixSettings', result => {
      const current = (result.autoFixSettings as Record<string, unknown>) ?? {};
      chrome.storage.local.set({ autoFixSettings: { ...current, autoFixByDefault: checked } });
    });
  };

  const handleAutoFixClear = () => {
    chrome.storage.local.remove(['autoFixSettings']);
    setAutoFixSaved(false);
    setAutoFixEditing(false);
    setAutoFixMasked('');
    setAnthropicApiKey('');
  };

  const jiraProjectLabel = (key: string) => {
    const p = allJiraProjects.find(proj => proj.key === key);
    return p ? `${p.name} (${p.key})` : key;
  };

  const version = chrome.runtime.getManifest().version;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <div className="relative z-[1] mx-auto max-w-3xl px-6 py-12">
        {/* Page header */}
        <div className="fade-slide-in mb-[var(--nope-space-2xl)] flex flex-col items-center text-center">
          <div
            className="border-border bg-bg-secondary mb-[var(--nope-space-lg)] flex h-10 w-10 items-center justify-center rounded-[var(--nope-radius-md)]"
            style={{ borderWidth: 1 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-text-primary">
              <path
                d="M7.878 5.214l-.703-.162a2.25 2.25 0 00-2.65 1.311l-.162.703a2.25 2.25 0 01-.84 1.214l-.855.57a2.25 2.25 0 00-.918 2.15l.855.57a2.25 2.25 0 01.84 1.214l.162.703a2.25 2.25 0 002.65 1.311l.703-.162a2.25 2.25 0 011.214.84l.57.855a2.25 2.25 0 002.15.918l.57-.855a2.25 2.25 0 011.214-.84l.703.162a2.25 2.25 0 002.65-1.311l-.162-.703a2.25 2.25 0 01.84-1.214l.855-.57a2.25 2.25 0 00.918-2.15l-.855-.57a2.25 2.25 0 01-.84-1.214l-.162-.703a2.25 2.25 0 00-2.65-1.311l-.703.162a2.25 2.25 0 01-1.214-.84l-.57-.855a2.25 2.25 0 00-2.15-.918l-.57.855a2.25 2.25 0 01-1.214.84z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </div>
          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
            Manage your connections, appearance, and preferences.
          </p>
        </div>

        {/* Two-column grid */}
        <div className="fade-slide-in grid grid-cols-2 items-start gap-[var(--nope-space-xl)]">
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
              <div className="border-border border-b p-[var(--nope-card-padding)]">
                <span className="text-text-primary mb-0.5 block text-xs font-medium">Personal Access Token</span>
                <span className="text-text-tertiary mb-1.5 block text-[11px]">
                  Used to create issues and upload screenshots to your repositories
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
                      <button
                        onClick={() => setChangingGithubToken(true)}
                        className="btn btn-secondary"
                        style={{ height: 32, borderRadius: 'var(--nope-input-radius)' }}>
                        Change
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => handleGitHubConnect(githubTokenInput)}
                          disabled={githubTokenValidating || !githubTokenInput.trim()}
                          className="bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">
                          {githubTokenValidating ? '...' : 'Connect'}
                        </button>
                        {changingGithubToken && (
                          <button
                            onClick={() => {
                              setChangingGithubToken(false);
                              setGithubTokenInput('');
                              setGithubTokenError('');
                            }}
                            className="text-text-tertiary cursor-pointer border-none bg-transparent text-xs hover:underline">
                            Cancel
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {githubConnected && !changingGithubToken && (
                    <button
                      onClick={handleGitHubDisconnect}
                      className="text-text-tertiary hover:text-accent-red mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] transition-colors">
                      Remove token
                    </button>
                  )}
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
                      className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-xs hover:underline">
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
                <div className="p-[var(--nope-card-padding)]">
                  <span className="text-text-secondary mb-1.5 block text-xs">Repositories</span>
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
                  <label htmlFor="settings-jira-domain" className="text-text-secondary mb-1 block text-xs">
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
                  <label htmlFor="settings-jira-email" className="text-text-secondary mb-1 block text-xs">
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
              <div className="border-border border-b p-[var(--nope-card-padding)]">
                <span className="text-text-primary mb-0.5 block text-xs font-medium">API Token</span>
                <span className="text-text-tertiary mb-1.5 block text-[11px]">
                  Used to create and manage Jira tickets from the browser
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
                      <button
                        onClick={() => setChangingJiraToken(true)}
                        className="btn btn-secondary"
                        style={{ height: 32, borderRadius: 'var(--nope-input-radius)' }}>
                        Change
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => handleJiraConnect(jiraTokenInput)}
                          disabled={jiraTokenValidating || !jiraTokenInput.trim()}
                          className="bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">
                          {jiraTokenValidating ? '...' : 'Connect'}
                        </button>
                        {changingJiraToken && (
                          <button
                            onClick={() => {
                              setChangingJiraToken(false);
                              setJiraTokenInput('');
                              setJiraTokenError('');
                            }}
                            className="text-text-tertiary cursor-pointer border-none bg-transparent text-xs hover:underline">
                            Cancel
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {jiraConnected && !changingJiraToken && (
                    <button
                      onClick={handleJiraDisconnect}
                      className="text-text-tertiary hover:text-accent-red mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] transition-colors">
                      Remove token
                    </button>
                  )}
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
                      className="text-text-tertiary mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-xs hover:underline">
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
                <div className="p-[var(--nope-card-padding)]">
                  <span className="text-text-secondary mb-1.5 block text-xs">Projects</span>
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
             Auto-fix with Claude Code — full width
             ═══════════════════════════════════════ */}
          {githubConnected && (
            <section ref={autofixRef} className="col-span-2">
              <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
                {/* Header */}
                <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
                  <StatusDot status={autoFixSaved ? 'green' : 'red'} />
                  <div className="flex flex-col">
                    <span className="text-text-primary text-sm font-medium">Auto-fix with Claude Code</span>
                    <span className="text-text-tertiary text-[11px]">
                      Automatically create fix PRs for reported issues using Claude Code
                    </span>
                  </div>
                  {/* Enable by default toggle — top right */}
                  <div className="ml-auto flex items-center gap-[var(--nope-space-md)]">
                    <span className="text-text-tertiary text-[11px]">Auto-fix by default</span>
                    <button
                      onClick={() => handleAutoFixByDefaultToggle(!autoFixByDefault)}
                      className="relative h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-none"
                      style={{
                        background: autoFixByDefault ? 'var(--nope-accent-green)' : 'var(--nope-border-hover)',
                        transition: 'background var(--nope-duration-fast) var(--nope-ease-out-cubic)',
                        opacity: autoFixSaved ? 1 : 0.3,
                        pointerEvents: autoFixSaved ? 'auto' : 'none',
                      }}>
                      <span
                        className="absolute top-0.5 block h-4 w-4 rounded-full bg-white"
                        style={{
                          left: autoFixByDefault ? 18 : 2,
                          transition: 'left var(--nope-duration-fast) var(--nope-ease-out-cubic)',
                        }}
                      />
                    </button>
                  </div>
                </div>

                {/* Two-column body: left = API key config, right = repo status */}
                <div className="grid grid-cols-2">
                  {/* Left: API key */}
                  <div className="border-border border-r p-[var(--nope-card-padding)]">
                    <span className="text-text-primary mb-0.5 block text-xs font-medium">Anthropic API Key</span>
                    <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px]">
                      Required to run Claude Code on your repositories
                    </span>
                    <div className="flex gap-[var(--nope-space-sm)]">
                      <input
                        type={autoFixSaved && !autoFixEditing ? 'text' : 'password'}
                        value={autoFixSaved && !autoFixEditing ? autoFixMasked : anthropicApiKey}
                        onChange={e => setAnthropicApiKey(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAutoFixSave()}
                        placeholder="sk-ant-api03-..."
                        disabled={autoFixSaved && !autoFixEditing}
                        className="input flex-1"
                        style={autoFixSaved && !autoFixEditing ? { opacity: 1 } : undefined}
                      />
                      {autoFixSaved && !autoFixEditing ? (
                        <button
                          onClick={() => setAutoFixEditing(true)}
                          className="btn btn-secondary"
                          style={{ height: 32, borderRadius: 'var(--nope-input-radius)' }}>
                          Change
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={handleAutoFixSave}
                            disabled={!anthropicApiKey.trim()}
                            className="bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">
                            Save
                          </button>
                          {autoFixEditing && (
                            <button
                              onClick={() => setAutoFixEditing(false)}
                              className="text-text-tertiary cursor-pointer border-none bg-transparent text-xs hover:underline">
                              Cancel
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    {autoFixSaved && !autoFixEditing && (
                      <button
                        onClick={handleAutoFixClear}
                        className="text-text-tertiary hover:text-accent-red mt-[var(--nope-space-sm)] cursor-pointer border-none bg-transparent text-[10px] transition-colors">
                        Remove key
                      </button>
                    )}
                  </div>

                  {/* Right: per-repo setup status */}
                  <div
                    className="p-[var(--nope-card-padding)]"
                    style={{
                      opacity: autoFixSaved ? 1 : 0.3,
                      pointerEvents: autoFixSaved ? 'auto' : 'none',
                      transition: 'opacity var(--nope-duration-normal) var(--nope-ease-out-cubic)',
                    }}>
                    <span className="text-text-primary mb-0.5 block text-xs font-medium">Repository setup</span>
                    <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px]">
                      Each repo needs a workflow file and the API key as a secret
                    </span>

                    {selectedRepos.length === 0 ? (
                      <p className="text-text-tertiary text-xs">Select repositories in the GitHub card first.</p>
                    ) : (
                      <div className="space-y-[var(--nope-space-sm)]">
                        {selectedRepos.map(repo => {
                          const wf = repoWorkflowStatus[repo] ?? 'checking';
                          const sec = repoSecretStatus[repo] ?? 'checking';
                          const allGood = wf === 'installed' && sec === 'set';
                          const repoName = repo.includes('/') ? repo.split('/')[1] : repo;

                          return (
                            <div
                              key={repo}
                              className="border-border flex items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-radius-sm)] border p-[var(--nope-space-sm)]">
                              <StatusDot
                                status={allGood ? 'green' : wf === 'checking' || sec === 'checking' ? 'orange' : 'red'}
                                size={6}
                              />
                              <span className="text-text-secondary min-w-0 flex-1 truncate text-xs" title={repo}>
                                {repoName}
                              </span>

                              {/* Workflow status */}
                              {wf === 'checking' ? (
                                <span className="text-text-tertiary text-[10px]">...</span>
                              ) : wf !== 'installed' ? (
                                <button
                                  onClick={() => handleInstallWorkflow(repo)}
                                  disabled={installingWorkflow === repo}
                                  className="text-accent cursor-pointer whitespace-nowrap border-none bg-transparent text-[10px] hover:underline disabled:opacity-50">
                                  {installingWorkflow === repo
                                    ? '...'
                                    : wf === 'outdated'
                                      ? 'Update workflow'
                                      : 'Install workflow'}
                                </button>
                              ) : null}

                              {/* Secret status */}
                              {sec === 'checking' ? null : sec !== 'set' ? (
                                <a
                                  href={`https://github.com/${repo}/settings/secrets/actions/new?name=ANTHROPIC_API_KEY`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-accent whitespace-nowrap text-[10px] no-underline hover:underline">
                                  Add secret
                                </a>
                              ) : null}

                              {/* All good checkmark */}
                              {allGood && <span className="text-accent-green text-[10px]">Ready</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ═══════════════════════════════════════
             Appearance
             ═══════════════════════════════════════ */}
          <section ref={appearanceRef}>
            <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
              <div className="flex items-center justify-between p-[var(--nope-card-padding)]">
                <div className="flex flex-col gap-0.5">
                  <span className="text-text-primary text-sm font-medium">Appearance</span>
                  <span className="text-text-tertiary text-xs">Switch between dark and light mode</span>
                </div>
                <ThemeToggle />
              </div>
            </div>
          </section>

          {/* ═══════════════════════════════════════
             About
             ═══════════════════════════════════════ */}
          <section ref={aboutRef} className="col-span-2">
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
