import StatusDot from '../components/StatusDot';
import { useEffect, useState } from 'react';

interface CompleteStepProps {
  onComplete: () => void;
  selectedPlatforms: string[];
}

interface ConnectionInfo {
  githubToken?: string;
  jiraDomain?: string;
  jiraEmail?: string;
}

const PLATFORM_NAMES: Record<string, string> = {
  github: 'GitHub',
  jira: 'Jira',
  productive: 'Productive',
};

const maskToken = (token: string): string => {
  if (token.length <= 8) return '****';
  return token.slice(0, 4) + '****' + token.slice(-4);
};

export default function CompleteStep({ onComplete, selectedPlatforms }: CompleteStepProps) {
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>({});

  useEffect(() => {
    chrome.storage.local.get(['githubToken', 'jiraDomain', 'jiraEmail'], result => {
      setConnectionInfo(result as ConnectionInfo);
    });
  }, []);

  const getDetail = (platform: string): string => {
    switch (platform) {
      case 'github':
        return connectionInfo.githubToken ? maskToken(connectionInfo.githubToken) : 'Not connected';
      case 'jira':
        return connectionInfo.jiraDomain || 'Not connected';
      case 'productive':
        return 'Connected';
      default:
        return '';
    }
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        {/* Green checkmark icon */}
        <div
          className="mb-[var(--nope-space-lg)] flex h-14 w-14 items-center justify-center rounded-full border"
          style={{
            borderColor: 'var(--nope-accent-green)',
            backgroundColor: 'rgba(0, 166, 126, 0.1)',
          }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M4.75 12.75L10 18.25L19.25 5.75"
              stroke="var(--nope-accent-green)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">You're all set</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Open the side panel on any page to start reporting issues. Click the extension icon or use the keyboard
          shortcut.
        </p>
      </div>

      {/* Connected platforms card */}
      <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <div className="stagger-in divide-border divide-y">
          {selectedPlatforms.map(platform => (
            <div key={platform} className="flex items-center gap-[var(--nope-card-gap)] p-[var(--nope-card-padding)]">
              <StatusDot status="green" />
              <span className="text-text-primary text-sm font-medium">{PLATFORM_NAMES[platform] || platform}</span>
              <span className="text-text-tertiary ml-auto font-mono text-xs">{getDetail(platform)}</span>
            </div>
          ))}
        </div>

        {/* CTA button */}
        <div className="border-border border-t p-[var(--nope-card-padding)]">
          <button
            onClick={onComplete}
            className="bg-text-primary text-bg h-10 w-full cursor-pointer rounded-[var(--nope-radius-md)] text-sm font-medium transition-opacity hover:opacity-90">
            Start reporting issues
          </button>
        </div>
      </div>

      {/* Below container */}
      <p className="text-text-tertiary mt-[var(--nope-space-lg)] text-xs">
        You can manage connections anytime from Settings
      </p>
    </div>
  );
}
