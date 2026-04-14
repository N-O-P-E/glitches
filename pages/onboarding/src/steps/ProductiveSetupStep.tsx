import AccordionStep from '../components/AccordionStep';
import TokenInput from '../components/TokenInput';
import { useEffect, useState } from 'react';

interface ProductiveSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const inlineCode = 'code-inline';
const inputClass = 'input w-full';

export default function ProductiveSetupStep({ onNext, onBack, onSkip }: ProductiveSetupStepProps) {
  const [connected, setConnected] = useState(false);
  const [existingInfo, setExistingInfo] = useState<
    { username: string; maskedToken: string; detail: string } | undefined
  >();
  const [orgId, setOrgId] = useState('');

  useEffect(() => {
    const initialize = async () => {
      const result = await chrome.storage.local.get(['productiveApiToken', 'productiveOrgId', 'productiveUser']);
      const token = result.productiveApiToken as string | undefined;
      const org = result.productiveOrgId as string | undefined;
      const user = result.productiveUser as string | undefined;
      if (!token || !org) return;

      setOrgId(org);
      setExistingInfo({
        username: user || 'Productive User',
        maskedToken: `${token.slice(0, 4)}····${token.slice(-4)}`,
        detail: org,
      });
      setConnected(true);
    };

    void initialize();
  }, []);

  const handleConnect = async (
    token: string,
  ): Promise<{ success: boolean; username?: string; detail?: string; error?: string }> => {
    const trimmedOrgId = orgId.trim();

    if (!trimmedOrgId) {
      return { success: false, error: 'Enter your Organization ID in step 1 first' };
    }

    return new Promise(resolve => {
      chrome.runtime.sendMessage(
        { type: 'VALIDATE_PRODUCTIVE_TOKEN', payload: { apiToken: token, orgId: trimmedOrgId } },
        response => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message });
            return;
          }
          const res = response as { success: boolean; displayName?: string; error?: string };
          if (res.success) {
            resolve({
              success: true,
              username: res.displayName || 'Productive User',
              detail: trimmedOrgId,
            });
          } else {
            resolve({ success: false, error: res.error || 'Authentication failed' });
          }
        },
      );
    });
  };

  return (
    <div className="fade-slide-in flex flex-col items-center">
      {/* Header */}
      <div className="mb-[var(--nope-space-xl)] flex flex-col items-center text-center">
        <span className="text-accent mb-[var(--nope-space-sm)] text-xs font-semibold uppercase tracking-wider">
          PRODUCTIVE
        </span>
        <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Productive</h1>
        <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-md text-sm leading-relaxed">
          Enter your Productive details to file visual bugs as tasks directly from the browser.
        </p>
      </div>

      {/* Accordion card */}
      <section className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <ol>
          <AccordionStep number={1} title="Enter your Organization ID" defaultOpen>
            <div>
              <label htmlFor="productive-org-id" className="text-text-secondary mb-1 block text-xs">
                Organization ID
              </label>
              <input
                id="productive-org-id"
                type="text"
                value={orgId}
                onChange={e => setOrgId(e.target.value)}
                placeholder="12345"
                className={inputClass}
              />
              <p className="text-text-tertiary mt-1.5 text-xs">
                Found in your Productive URL: <span className={inlineCode}>app.productive.io/12345/...</span>
              </p>
            </div>
          </AccordionStep>

          <AccordionStep number={2} title="Create an API token">
            <ol className="text-text-tertiary list-inside list-decimal space-y-1.5">
              <li>
                Open{' '}
                <a
                  href="https://app.productive.io/profile/api-integrations"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline underline-offset-2">
                  app.productive.io/profile/api-integrations
                </a>
              </li>
              <li>
                Click <span className={inlineCode}>Generate API token</span>
              </li>
              <li>
                Give it a label, e.g. <span className={inlineCode}>Visual Issue Reporter</span>
              </li>
              <li>Copy the generated token</li>
            </ol>
          </AccordionStep>

          <AccordionStep number={3} title="Paste your token">
            <TokenInput
              placeholder="Your Productive API token"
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
