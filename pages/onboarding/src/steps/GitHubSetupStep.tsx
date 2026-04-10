import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';

interface GitHubSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'bg-bg-tertiary px-1.5 py-0.5 rounded text-[11px] text-text-primary font-mono';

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
          <ol className="text-text-secondary list-inside list-decimal space-y-2 text-sm leading-relaxed">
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

        <AccordionStep
          number={2}
          title={
            <>
              Select the <span className={inlineCode}>repo</span> scope
            </>
          }>
          <div className="text-text-secondary space-y-2 text-sm leading-relaxed">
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
          <p className="text-text-tertiary text-xs leading-relaxed">
            Stored locally in Chrome's encrypted storage. Never sent anywhere except GitHub's API.
          </p>
        </div>
      </div>

      {/* Navigation — matches Platform step pattern */}
      <div className="mt-[var(--nope-space-xl)] flex w-full items-center justify-between">
        <button
          onClick={onBack}
          className="bg-bg-tertiary text-text-primary border-border flex h-9 cursor-pointer items-center gap-1 rounded-[var(--nope-radius-md)] border px-[var(--nope-space-lg)] text-[13px] font-medium transition-opacity hover:opacity-90">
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
        <button
          onClick={onSkip}
          className="text-text-tertiary h-9 cursor-pointer text-[13px] font-medium transition-opacity hover:opacity-80">
          Skip for now
        </button>
      </div>
    </div>
  );
}
