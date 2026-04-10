import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';
import { useEffect, useState } from 'react';

interface GitHubSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'code-inline';

export default function GitHubSetupStep({ onNext, onBack, onSkip }: GitHubSetupStepProps) {
  const [connected, setConnected] = useState(false);
  const [existingInfo, setExistingInfo] = useState<
    { username: string; maskedToken: string; detail: string } | undefined
  >();

  useEffect(() => {
    chrome.storage.local.get(['githubToken'], async result => {
      const token = result.githubToken as string | undefined;
      if (!token) return;
      try {
        const res = await fetch('https://api.github.com/user', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        });
        if (res.ok) {
          const user = await res.json();
          setExistingInfo({
            username: user.login,
            maskedToken: `${token.slice(0, 4)}····${token.slice(-4)}`,
            detail: 'repo scope',
          });
          setConnected(true);
        }
      } catch {
        /* ignore */
      }
    });
  }, []);

  const handleConnect = async (token: string) => {
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const user = await res.json();
        await chrome.storage.local.set({ githubToken: token });
        return { success: true, username: user.login, detail: 'repo scope' };
      }
      return { success: false, error: 'Invalid or expired token' };
    } catch {
      return { success: false, error: 'Connection failed' };
    }
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-xs font-semibold uppercase tracking-wider">
          GitHub
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect GitHub</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Create a Personal Access Token so VIR can create issues and upload screenshots.
        </p>
      </div>

      {/* Accordion card */}
      <div className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <AccordionStep number={1} title="Create a Personal Access Token" defaultOpen>
          <ol className="text-text-tertiary list-inside list-decimal space-y-1.5">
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
              Click <span className={inlineCode}>Generate new token</span> and choose{' '}
              <span className={inlineCode}>Classic</span>
            </li>
            <li>Give it a descriptive name, e.g. "Visual Issue Reporter"</li>
            <li>Set an expiration (or choose "No expiration")</li>
          </ol>
        </AccordionStep>

        <AccordionStep number={2} title="Select the repo scope">
          <div className="text-text-tertiary space-y-1.5">
            <p>
              Under <strong className="text-text-primary font-medium">Select scopes</strong>, check the{' '}
              <span className={inlineCode}>repo</span> box. This grants access to create issues and upload attachments.
            </p>
            <p>
              Then click <span className={inlineCode}>Generate token</span> and copy the token that starts with{' '}
              <span className={inlineCode}>ghp_</span>.
            </p>
          </div>
        </AccordionStep>

        <AccordionStep number={3} title="Paste your token">
          <TokenInput
            placeholder="ghp_xxxxxxxxxxxx"
            onConnect={handleConnect}
            onConnected={() => setConnected(true)}
            connectedInfo={existingInfo}
          />
        </AccordionStep>
      </div>

      {/* Privacy note — between card and buttons */}
      <p className="text-text-tertiary mt-[var(--nope-space-lg)] text-center text-xs leading-relaxed">
        Stored locally in Chrome's encrypted storage.
      </p>

      {/* Navigation */}
      <div className="mt-[var(--nope-space-lg)] flex w-full items-center justify-between">
        <button onClick={onBack} className="btn btn-secondary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M15 20L7.707 12.707a1 1 0 010-1.414L15 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          Back
        </button>
        {connected ? (
          <button onClick={onNext} className="btn btn-primary">
            Continue
          </button>
        ) : (
          <button onClick={onSkip} className="btn btn-secondary">
            Skip for now
          </button>
        )}
      </div>
    </div>
  );
}
