import StatusDot from '../components/StatusDot';
import { useEffect, useState } from 'react';

interface CompleteStepProps {
  onComplete: () => void;
  selectedPlatforms: string[];
}

interface ConnectionInfo {
  githubPat?: string;
  githubToken?: string;
  githubPatUser?: string;
  jiraDomain?: string;
  jiraEmail?: string;
}

const ALL_PLATFORMS = ['github', 'jira', 'productive', 'notion'];

const PLATFORM_NAMES: Record<string, string> = {
  github: 'GitHub',
  jira: 'Jira',
  productive: 'Productive',
  notion: 'Notion',
};

const maskToken = (token: string): string => {
  if (token.length <= 8) return '****';
  return token.slice(0, 4) + '····' + token.slice(-4);
};

export default function CompleteStep({ onComplete, selectedPlatforms }: CompleteStepProps) {
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>({});

  useEffect(() => {
    chrome.storage.local.get(['githubPat', 'githubPatUser', 'githubToken', 'jiraDomain', 'jiraEmail'], result => {
      setConnectionInfo(result as ConnectionInfo);
    });
  }, []);

  const isConnected = (platform: string): boolean => {
    switch (platform) {
      case 'github':
        return !!(connectionInfo.githubPat || connectionInfo.githubToken);
      case 'jira':
        return !!connectionInfo.jiraDomain;
      default:
        return false;
    }
  };

  const getDetail = (platform: string): string => {
    switch (platform) {
      case 'github':
        if (connectionInfo.githubPatUser) {
          return connectionInfo.githubPatUser;
        }
        if (connectionInfo.githubPat) {
          return maskToken(connectionInfo.githubPat);
        }
        return connectionInfo.githubToken ? maskToken(connectionInfo.githubToken) : 'Not connected';
      case 'jira':
        return connectionInfo.jiraDomain || 'Not connected';
      default:
        return 'Not connected';
    }
  };

  // Sort: connected first, then not connected
  const sortedPlatforms = [...ALL_PLATFORMS].sort((a, b) => {
    const aConnected = selectedPlatforms.includes(a) && isConnected(a);
    const bConnected = selectedPlatforms.includes(b) && isConnected(b);
    if (aConnected && !bConnected) return -1;
    if (!aConnected && bConnected) return 1;
    return 0;
  });

  return (
    <div className="fade-slide-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        {/* Robot icon — same as welcome step */}
        <div
          className="border-border bg-bg-secondary mb-[var(--nope-space-lg)] flex h-10 w-10 items-center justify-center rounded-[var(--nope-radius-md)]"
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
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">You&apos;re all set</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Open the side panel on any page to start reporting issues.
        </p>
      </div>

      {/* Platforms status card */}
      <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <div className="stagger-in divide-border divide-y">
          {sortedPlatforms.map(platform => {
            const connected = selectedPlatforms.includes(platform) && isConnected(platform);
            return (
              <div key={platform} className="flex items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)]">
                <StatusDot status={connected ? 'green' : 'red'} />
                <span className="text-text-primary text-sm font-medium">{PLATFORM_NAMES[platform]}</span>
                <span className="text-text-tertiary ml-auto text-xs">
                  {connected ? getDetail(platform) : 'Not connected'}
                </span>
              </div>
            );
          })}
        </div>

        {/* CTA button */}
        <div className="border-border border-t p-[var(--nope-card-padding)]">
          <button onClick={onComplete} className="btn btn-primary btn-full">
            Start reporting issues
          </button>
        </div>
      </div>

      {/* Below container */}
      <p className="text-text-tertiary mt-[var(--nope-space-lg)] text-center text-xs">
        You can manage connections anytime from Settings
      </p>
    </div>
  );
}
