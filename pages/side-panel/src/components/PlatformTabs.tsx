interface PlatformTabsProps {
  active: Platform;
  onChange: (platform: Platform) => void;
  githubConnected: boolean;
  jiraConnected: boolean;
}

const GitHubIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

const JiraIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M11.571 11.513H0a5.218 5.218 0 005.232 5.215h2.13v2.057A5.215 5.215 0 0012.575 24V12.518a1.005 1.005 0 00-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 005.215 5.214h2.129v2.058a5.218 5.218 0 005.215 5.214V6.758a1.001 1.001 0 00-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 005.215 5.215h2.129v2.057A5.215 5.215 0 0024.013 12.487V1.005A1.005 1.005 0 0023.013 0z" />
  </svg>
);

const tabs: {
  platform: Platform;
  label: string;
  Icon: () => JSX.Element;
  connectedKey: 'githubConnected' | 'jiraConnected';
}[] = [
  { platform: 'github', label: 'GitHub', Icon: GitHubIcon, connectedKey: 'githubConnected' },
  { platform: 'jira', label: 'Jira', Icon: JiraIcon, connectedKey: 'jiraConnected' },
];

const PlatformTabs = ({ active, onChange, githubConnected, jiraConnected }: PlatformTabsProps) => {
  const connected = { githubConnected, jiraConnected };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        gap: 0,
        background: 'var(--bg-secondary)',
        borderRadius: 12,
        padding: 3,
      }}>
      {tabs.map(({ platform, label, Icon, connectedKey }) => {
        const isActive = active === platform;
        const isConnected = connected[connectedKey];

        return (
          <button
            key={platform}
            disabled={!isConnected}
            onClick={isConnected ? () => onChange(platform) : undefined}
            title={isConnected ? undefined : 'Connect in Settings'}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: isActive ? 'var(--bg-input)' : 'transparent',
              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontFamily: 'var(--font-body)',
              fontSize: 13,
              fontWeight: isActive ? 600 : 500,
              cursor: isConnected ? 'pointer' : 'not-allowed',
              opacity: isConnected ? 1 : 0.5,
              boxShadow: isActive ? '0 1px 4px rgba(0,0,0,0.18), inset 0 0 0 1px var(--border-subtle)' : 'none',
              transition: 'all 0.15s ease',
              boxSizing: 'border-box',
            }}>
            <Icon />
            {label}
          </button>
        );
      })}
    </div>
  );
};

export type Platform = 'github' | 'jira';

export default PlatformTabs;
