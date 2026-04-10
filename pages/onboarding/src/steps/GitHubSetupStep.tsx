import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';

interface GitHubSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'code-inline';

export default function GitHubSetupStep({ onBack, onSkip }: GitHubSetupStepProps) {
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
          <TokenInput placeholder="ghp_xxxxxxxxxxxx" onConnect={handleConnect} />
        </AccordionStep>

        {/* Privacy note */}
        <div className="p-[var(--nope-card-padding)]">
          <div className="text-text-tertiary flex items-start gap-[var(--nope-space-sm)] text-xs leading-relaxed">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="mt-px flex-shrink-0">
              <path
                d="M4.75 11.75C4.75 10.6454 5.64543 9.75 6.75 9.75H17.25C18.3546 9.75 19.25 10.6454 19.25 11.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V11.75Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.25 9.75V7.25C16.25 4.90279 14.3472 3 12 3C9.65279 3 7.75 4.90279 7.75 7.25V9.75"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 14V17"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Stored locally in Chrome's encrypted storage. Never sent anywhere except GitHub's API.</span>
          </div>
        </div>
      </div>

      {/* Navigation — matches Platform step pattern */}
      <div className="mt-[var(--nope-space-xl)] flex w-full items-center justify-between">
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
        <button onClick={onSkip} className="btn btn-secondary">
          Skip for now
        </button>
      </div>
    </div>
  );
}
