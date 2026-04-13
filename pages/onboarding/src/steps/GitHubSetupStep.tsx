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

  const validateToken = (token: string) =>
    new Promise<{ success: boolean; login?: string; error?: string }>(resolve => {
      chrome.runtime.sendMessage({ type: 'VALIDATE_TOKEN', payload: { token } }, response => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response as { success: boolean; login?: string; error?: string });
      });
    });

  const checkConnection = () =>
    new Promise<{ connected: boolean; login?: string }>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, response => {
        if (chrome.runtime.lastError) {
          resolve({ connected: false });
          return;
        }
        resolve((response as { connected: boolean; login?: string } | undefined) ?? { connected: false });
      });
    });

  useEffect(() => {
    const initialize = async () => {
      const current = await checkConnection();
      if (current.connected) {
        const username = current.login ?? 'Connected';
        setExistingInfo({
          username,
          maskedToken: 'Stored in extension',
          detail: 'repo scope',
        });
        setConnected(true);
        return;
      }

      // One-time migration for older onboarding versions that saved githubToken.
      const { githubToken } = await chrome.storage.local.get(['githubToken']);
      const legacyToken = githubToken as string | undefined;
      if (!legacyToken) return;

      const validated = await validateToken(legacyToken);
      if (validated.success) {
        await chrome.storage.local.remove(['githubToken']);
        setExistingInfo({
          username: validated.login ?? 'Connected',
          maskedToken: `${legacyToken.slice(0, 4)}····${legacyToken.slice(-4)}`,
          detail: 'repo scope',
        });
        setConnected(true);
      }
    };

    void initialize();
  }, []);

  const handleConnect = async (token: string) => {
    const result = await validateToken(token);
    if (result.success) {
      await chrome.storage.local.remove(['githubToken']);
      return { success: true, username: result.login ?? 'Connected', detail: 'repo scope' };
    }
    return { success: false, error: result.error ?? 'Invalid or expired token' };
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
      <section className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <ol>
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
                <span className={inlineCode}>repo</span> box. This grants access to create issues and upload
                attachments.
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
        </ol>
      </section>

      <small className="text-text-tertiary mt-[var(--nope-space-md)] block text-center text-xs leading-relaxed">
        Stored locally in Chrome&apos;s encrypted storage.
      </small>

      <nav className="mt-[var(--nope-space-md)] flex w-full items-center justify-between">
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
      </nav>
    </div>
  );
}
