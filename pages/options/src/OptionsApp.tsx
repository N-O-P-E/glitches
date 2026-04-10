import SettingsRow from './components/SettingsRow';
import SettingsSection from './components/SettingsSection';
import Toggle from './components/Toggle';
import { useEffect, useState } from 'react';

interface ConnectionState {
  githubToken?: string;
  jiraDomain?: string;
  jiraEmail?: string;
  jiraToken?: string;
  selectedRepo?: string;
  selectedBranch?: string;
  selectedJiraProject?: string;
  theme?: string;
}

export default function OptionsApp() {
  const [state, setState] = useState<ConnectionState>({});
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [autoFixEnabled, setAutoFixEnabled] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(
      [
        'githubToken',
        'jiraDomain',
        'jiraEmail',
        'jiraToken',
        'selectedRepo',
        'selectedBranch',
        'selectedJiraProject',
        'theme',
        'autoFixSettings',
      ],
      result => {
        setState(result as ConnectionState);
        if (result.theme === 'light' || result.theme === 'dark') {
          setTheme(result.theme);
          document.documentElement.setAttribute('data-theme', result.theme);
        }
        if (result.autoFixSettings) {
          const s = result.autoFixSettings as { anthropicApiKey?: string };
          setAutoFixEnabled(!!s.anthropicApiKey);
        }
      },
    );
  }, []);

  const toggleTheme = (t: 'dark' | 'light') => {
    setTheme(t);
    document.documentElement.setAttribute('data-theme', t);
    chrome.storage.local.set({ theme: t });
  };

  const maskToken = (token: string) => `${token.slice(0, 4)}····${token.slice(-4)}`;

  const openOnboarding = (step?: string) => {
    const url = step
      ? chrome.runtime.getURL(`onboarding/index.html?step=${step}`)
      : chrome.runtime.getURL('onboarding/index.html');
    chrome.tabs.create({ url });
  };

  const disconnectGitHub = () => {
    chrome.storage.local.remove(['githubToken', 'repoList', 'selectedRepo', 'selectedBranch']);
    setState(prev => ({ ...prev, githubToken: undefined, selectedRepo: undefined, selectedBranch: undefined }));
  };

  const disconnectJira = () => {
    chrome.storage.local.remove(['jiraDomain', 'jiraEmail', 'jiraToken', 'selectedJiraProject', 'jiraProjectList']);
    setState(prev => ({
      ...prev,
      jiraDomain: undefined,
      jiraEmail: undefined,
      jiraToken: undefined,
      selectedJiraProject: undefined,
    }));
  };

  return (
    <div className="bg-bg min-h-screen font-sans">
      <div className="mx-auto flex max-w-lg flex-col gap-[var(--nope-space-xl)] px-6 py-12">
        {/* Header */}
        <header>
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
            Manage your Visual Issue Reporter configuration.
          </p>
        </header>

        {/* GitHub Section */}
        <SettingsSection
          icon={
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          }
          title="GitHub">
          {state.githubToken ? (
            <>
              <SettingsRow label="Token" description={maskToken(state.githubToken)}>
                <div className="flex gap-[var(--nope-space-sm)]">
                  <button
                    onClick={() => openOnboarding('github')}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px' }}>
                    Change
                  </button>
                  <button
                    onClick={disconnectGitHub}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px', color: 'var(--nope-accent-red)' }}>
                    Remove
                  </button>
                </div>
              </SettingsRow>
              {state.selectedRepo && (
                <SettingsRow label="Repository" description={state.selectedRepo}>
                  <span className="text-text-tertiary text-xs">{state.selectedBranch || 'main'}</span>
                </SettingsRow>
              )}
            </>
          ) : (
            <SettingsRow label="Not connected" description="Connect to create GitHub issues">
              <button
                onClick={() => openOnboarding('github')}
                className="btn btn-accent"
                style={{ height: 28, fontSize: 12, padding: '0 10px' }}>
                Connect
              </button>
            </SettingsRow>
          )}
        </SettingsSection>

        {/* Jira Section */}
        <SettingsSection
          icon={
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#2684FF">
              <path d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z" />
            </svg>
          }
          title="Jira">
          {state.jiraDomain ? (
            <>
              <SettingsRow label="Domain" description={state.jiraDomain}>
                <div className="flex gap-[var(--nope-space-sm)]">
                  <button
                    onClick={() => openOnboarding('jira')}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px' }}>
                    Change
                  </button>
                  <button
                    onClick={disconnectJira}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px', color: 'var(--nope-accent-red)' }}>
                    Remove
                  </button>
                </div>
              </SettingsRow>
              {state.jiraEmail && <SettingsRow label="Email" description={state.jiraEmail} />}
              {state.selectedJiraProject && <SettingsRow label="Project" description={state.selectedJiraProject} />}
            </>
          ) : (
            <SettingsRow label="Not connected" description="Connect to create Jira tickets">
              <button
                onClick={() => openOnboarding('jira')}
                className="btn btn-accent"
                style={{ height: 28, fontSize: 12, padding: '0 10px' }}>
                Connect
              </button>
            </SettingsRow>
          )}
        </SettingsSection>

        {/* Appearance Section */}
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
          <SettingsRow label="Theme" description="Choose your preferred color scheme">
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

        {/* Auto-fix Section */}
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
              <path d="M3.75 20.2497L11.5 12.4998" />
              <path d="M17.8386 5.50854C18.2497 5.33894 18.6611 5.75028 18.4915 6.16142L17.2278 9.22477C17.1563 9.3981 17.1878 9.59686 17.3094 9.73961L19.4578 12.2625C19.7461 12.6012 19.482 13.1195 19.0386 13.0852L15.7347 12.83C15.5478 12.8156 15.3685 12.907 15.2703 13.0667L13.5347 15.8896C13.3018 16.2685 12.7272 16.1775 12.6228 15.7452L11.8445 12.5241C11.8004 12.3419 11.6581 12.1996 11.4759 12.1555L8.25484 11.3772C7.82253 11.2728 7.73153 10.6982 8.1104 10.4653L10.9333 8.72974C11.093 8.63154 11.1844 8.45224 11.17 8.2653L10.9148 4.96139C10.8805 4.51796 11.3989 4.25386 11.7375 4.54221L14.2604 6.69064C14.4031 6.8122 14.6019 6.84368 14.7752 6.77218L17.8386 5.50854Z" />
            </svg>
          }
          title="Auto-fix">
          <SettingsRow label="Claude Code" description="Automatically create PRs to fix reported issues">
            <Toggle checked={autoFixEnabled} onChange={() => openOnboarding()} label="Auto-fix with Claude Code" />
          </SettingsRow>
        </SettingsSection>

        {/* About Section */}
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
          <SettingsRow label="Setup wizard" description="Re-run the onboarding setup">
            <button
              onClick={() => openOnboarding()}
              className="btn btn-secondary"
              style={{ height: 28, fontSize: 12, padding: '0 10px' }}>
              Open
            </button>
          </SettingsRow>
        </SettingsSection>
      </div>
    </div>
  );
}
