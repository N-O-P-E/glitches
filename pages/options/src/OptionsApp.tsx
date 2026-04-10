import DotGridBackground from './components/DotGridBackground';
import SettingsRow from './components/SettingsRow';
import SettingsSection from './components/SettingsSection';
import StatusDot from './components/StatusDot';
import Toggle from './components/Toggle';
import { useEffect, useState, useCallback } from 'react';

interface ConnectionState {
  githubToken?: string;
  jiraDomain?: string;
  jiraEmail?: string;
  jiraToken?: string;
  selectedRepo?: string;
  selectedBranch?: string;
  selectedJiraProject?: string;
  repoList?: string[];
  jiraProjectList?: Array<{ key: string; name: string }>;
  theme?: string;
  autoFixSettings?: { anthropicApiKey?: string; systemPrompt?: string; model?: string };
}

const ALL_CONNECTORS = [
  { id: 'github', name: 'GitHub', color: '#fff' },
  { id: 'jira', name: 'Jira', color: '#2684FF' },
  { id: 'productive', name: 'Productive', color: '#AB40FF' },
  { id: 'notion', name: 'Notion', color: '#fff' },
];

const maskToken = (token: string) => (token.length > 8 ? `${token.slice(0, 4)}····${token.slice(-4)}` : '••••••');

export default function OptionsApp() {
  const [state, setState] = useState<ConnectionState>({});
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const load = useCallback(() => {
    chrome.storage.local.get(null, result => {
      setState(result as ConnectionState);
      if (result.theme === 'light' || result.theme === 'dark') {
        setTheme(result.theme);
        document.documentElement.setAttribute('data-theme', result.theme);
      }
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isConnected = (id: string) => {
    if (id === 'github') return !!state.githubToken;
    if (id === 'jira') return !!state.jiraDomain && !!state.jiraToken;
    return false;
  };

  const toggleTheme = (t: 'dark' | 'light') => {
    setTheme(t);
    document.documentElement.setAttribute('data-theme', t);
    chrome.storage.local.set({ theme: t });
  };

  const disconnect = (id: string) => {
    if (id === 'github') {
      chrome.storage.local.remove(['githubToken', 'repoList', 'selectedRepo', 'selectedBranch']);
    } else if (id === 'jira') {
      chrome.storage.local.remove(['jiraDomain', 'jiraEmail', 'jiraToken', 'selectedJiraProject', 'jiraProjectList']);
    }
    load();
  };

  const openOnboarding = (step?: string) => {
    const url = step
      ? chrome.runtime.getURL(`onboarding/index.html?step=${step}`)
      : chrome.runtime.getURL('onboarding/index.html');
    chrome.tabs.create({ url });
  };

  const connectedCount = ALL_CONNECTORS.filter(c => isConnected(c.id)).length;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <div className="relative z-[1] mx-auto max-w-4xl px-6 py-12">
        {/* Header */}
        <header className="mb-[var(--nope-space-xl)]">
          <div
            className="border-border bg-bg-secondary mb-[var(--nope-space-md)] flex h-10 w-10 items-center justify-center rounded-[var(--nope-radius-md)]"
            style={{ borderWidth: 1 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-text-primary">
              <path
                d="M12 3.75H6.78125C5.67668 3.75 4.78125 4.64543 4.78125 5.75V11.25C4.78125 12.3546 5.67668 13.25 6.78125 13.25H17.2188C18.3233 13.25 19.2188 12.3546 19.2188 11.25V5.75C19.2188 4.64543 18.3233 3.75 17.2188 3.75H12ZM12 3.75V1.75M8.75 7.75V9.25M15.25 7.75V9.25M5.75 13.25V14.25M5.75 14.25V15C5.75 18.4518 8.54822 21.25 12 21.25C15.4518 21.25 18.25 18.4518 18.25 15V14.25M5.75 14.25L3.75 16.25M18.25 14.25V13.25M18.25 14.25L20.25 16.25"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-text-secondary mt-[var(--nope-space-xs)] text-sm">
            {connectedCount} of {ALL_CONNECTORS.length} connectors active
          </p>
        </header>

        {/* Two-column grid */}
        <div className="grid gap-[var(--nope-space-xl)] lg:grid-cols-[1fr_320px]">
          {/* Left column — Connectors */}
          <div className="flex flex-col gap-[var(--nope-space-xl)]">
            {/* Connectors overview */}
            <SettingsSection
              icon={
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round">
                  <path d="M9.75 5.52L10.72 4.56C13.13 2.15 17.03 2.15 19.44 4.56C21.85 6.97 21.85 10.87 19.44 13.28L18.47 14.25M5.53 9.75L4.56 10.72C2.15 13.13 2.15 17.03 4.56 19.44C6.97 21.85 10.87 21.85 13.28 19.44L14.25 18.48M9.5 14.5L14.5 9.5" />
                </svg>
              }
              title="Connectors">
              {ALL_CONNECTORS.map(connector => {
                const connected = isConnected(connector.id);
                return (
                  <div
                    key={connector.id}
                    className="flex items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)]">
                    <StatusDot status={connected ? 'green' : 'red'} />
                    <span className="text-text-primary text-sm font-medium">{connector.name}</span>
                    <span className="text-text-tertiary ml-auto text-xs">
                      {connected ? 'Connected' : 'Not connected'}
                    </span>
                    {!connected && connector.id !== 'productive' && connector.id !== 'notion' && (
                      <button
                        onClick={() => openOnboarding(connector.id)}
                        className="btn btn-accent"
                        style={{ height: 26, fontSize: 11, padding: '0 10px' }}>
                        Setup
                      </button>
                    )}
                    {!connected && (connector.id === 'productive' || connector.id === 'notion') && (
                      <span className="text-text-tertiary text-[10px]">Coming soon</span>
                    )}
                  </div>
                );
              })}
            </SettingsSection>

            {/* GitHub details */}
            {state.githubToken && (
              <SettingsSection
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                  </svg>
                }
                title="GitHub">
                <SettingsRow label="Personal Access Token" description={maskToken(state.githubToken)}>
                  <div className="flex gap-[var(--nope-space-sm)]">
                    <button
                      onClick={() => openOnboarding('github')}
                      className="btn btn-secondary"
                      style={{ height: 26, fontSize: 11, padding: '0 10px' }}>
                      Change
                    </button>
                    <button
                      onClick={() => disconnect('github')}
                      className="btn btn-secondary"
                      style={{ height: 26, fontSize: 11, padding: '0 10px', color: 'var(--nope-accent-red)' }}>
                      Remove
                    </button>
                  </div>
                </SettingsRow>
                <SettingsRow label="Repository" description={state.selectedRepo || 'Not selected'}>
                  {state.repoList && state.repoList.length > 0 && (
                    <select
                      value={state.selectedRepo || ''}
                      onChange={e => {
                        chrome.storage.local.set({ selectedRepo: e.target.value });
                        setState(prev => ({ ...prev, selectedRepo: e.target.value }));
                      }}
                      className="input"
                      style={{ width: 180 }}>
                      <option value="">Select...</option>
                      {state.repoList.map(r => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  )}
                </SettingsRow>
                {state.selectedRepo && <SettingsRow label="Branch" description={state.selectedBranch || 'main'} />}
                <SettingsRow label="Auto-fix with Claude Code" description="Automatically create PRs to fix issues">
                  <Toggle
                    checked={!!state.autoFixSettings?.anthropicApiKey}
                    onChange={() => openOnboarding()}
                    label="Auto-fix"
                  />
                </SettingsRow>
              </SettingsSection>
            )}

            {/* Jira details */}
            {state.jiraDomain && (
              <SettingsSection
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#2684FF">
                    <path d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z" />
                  </svg>
                }
                title="Jira">
                <SettingsRow label="Domain" description={state.jiraDomain}>
                  <div className="flex gap-[var(--nope-space-sm)]">
                    <button
                      onClick={() => openOnboarding('jira')}
                      className="btn btn-secondary"
                      style={{ height: 26, fontSize: 11, padding: '0 10px' }}>
                      Change
                    </button>
                    <button
                      onClick={() => disconnect('jira')}
                      className="btn btn-secondary"
                      style={{ height: 26, fontSize: 11, padding: '0 10px', color: 'var(--nope-accent-red)' }}>
                      Remove
                    </button>
                  </div>
                </SettingsRow>
                {state.jiraEmail && <SettingsRow label="Email" description={state.jiraEmail} />}
                <SettingsRow label="API Token" description={state.jiraToken ? maskToken(state.jiraToken) : 'Not set'} />
                {state.selectedJiraProject && (
                  <SettingsRow label="Default Project" description={state.selectedJiraProject}>
                    {state.jiraProjectList && state.jiraProjectList.length > 0 && (
                      <select
                        value={state.selectedJiraProject || ''}
                        onChange={e => {
                          chrome.storage.local.set({ selectedJiraProject: e.target.value });
                          setState(prev => ({ ...prev, selectedJiraProject: e.target.value }));
                        }}
                        className="input"
                        style={{ width: 160 }}>
                        {state.jiraProjectList.map(p => (
                          <option key={p.key} value={p.key}>
                            {p.name} ({p.key})
                          </option>
                        ))}
                      </select>
                    )}
                  </SettingsRow>
                )}
              </SettingsSection>
            )}
          </div>

          {/* Right column — Preferences */}
          <div className="flex flex-col gap-[var(--nope-space-xl)]">
            {/* Appearance */}
            <SettingsSection
              icon={
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5.25" />
                  <path d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248" />
                </svg>
              }
              title="Appearance">
              <SettingsRow label="Theme" description="Color scheme">
                <div className="flex gap-1">
                  {(['dark', 'light'] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => toggleTheme(t)}
                      className="cursor-pointer rounded-[var(--nope-radius-sm)] border px-2.5 py-1 text-xs capitalize"
                      style={{
                        background: theme === t ? 'var(--nope-bg-tertiary)' : 'transparent',
                        borderColor: theme === t ? 'var(--nope-border-hover)' : 'var(--nope-border)',
                        color: theme === t ? 'var(--nope-text-primary)' : 'var(--nope-text-tertiary)',
                        transition: `all var(--nope-duration-fast) var(--nope-ease-out-cubic)`,
                      }}>
                      {t}
                    </button>
                  ))}
                </div>
              </SettingsRow>
            </SettingsSection>

            {/* About */}
            <SettingsSection
              icon={
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9.25" />
                  <path d="M12 8V12.25M12 16V16.01" />
                </svg>
              }
              title="About">
              <SettingsRow label="Visual Issue Reporter" description="Built by Studio N.O.P.E.">
                <span className="text-text-tertiary text-xs">v1.0.0</span>
              </SettingsRow>
              <SettingsRow label="Setup wizard" description="Re-run onboarding">
                <button
                  onClick={() => openOnboarding()}
                  className="btn btn-secondary"
                  style={{ height: 26, fontSize: 11, padding: '0 10px' }}>
                  Open
                </button>
              </SettingsRow>
            </SettingsSection>
          </div>
        </div>
      </div>
    </div>
  );
}
