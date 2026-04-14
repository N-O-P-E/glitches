import { useEffect, useState } from 'react';

interface ProductiveSetupStepProps {
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

type TokenState = 'default' | 'validating' | 'connected' | 'error';

export default function ProductiveSetupStep({ onNext, onBack, onSkip }: ProductiveSetupStepProps) {
  const [connected, setConnected] = useState(false);
  const [orgId, setOrgId] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [tokenState, setTokenState] = useState<TokenState>('default');
  const [maskedToken, setMaskedToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(['productiveApiToken', 'productiveOrgId', 'productiveUser'], result => {
      const token = result.productiveApiToken as string | undefined;
      const org = result.productiveOrgId as string | undefined;
      const user = result.productiveUser as string | undefined;
      if (token && org) {
        setOrgId(org);
        setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setDisplayName(user || 'Productive User');
        setTokenState('connected');
        setConnected(true);
      }
    });
  }, []);

  const handleConnect = async () => {
    const trimmedOrgId = orgId.trim();
    const trimmedToken = apiToken.trim();
    if (!trimmedOrgId || !trimmedToken) return;

    setTokenState('validating');
    setError('');

    const res = await new Promise<{ success: boolean; displayName?: string; error?: string }>(resolve => {
      chrome.runtime.sendMessage(
        { type: 'VALIDATE_PRODUCTIVE_TOKEN', payload: { apiToken: trimmedToken, orgId: trimmedOrgId } },
        response => {
          if (chrome.runtime.lastError) {
            resolve({ success: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response as { success: boolean; displayName?: string; error?: string });
        },
      );
    });

    if (res.success) {
      setMaskedToken(`${trimmedToken.slice(0, 4)}····${trimmedToken.slice(-4)}`);
      setDisplayName(res.displayName || 'Productive User');
      setApiToken('');
      setTokenState('connected');
      setConnected(true);
    } else {
      setTokenState('error');
      setError(res.error || 'Authentication failed');
    }
  };

  const handleEdit = () => {
    setTokenState('default');
    setApiToken('');
    setConnected(false);
  };

  const handleDisconnect = () => {
    chrome.runtime.sendMessage({ type: 'REMOVE_PRODUCTIVE_TOKEN' }).catch(() => {});
    setTokenState('default');
    setMaskedToken('');
    setDisplayName('');
    setApiToken('');
    setOrgId('');
    setConnected(false);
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
          File visual bugs as tasks directly in your Productive workspace.
        </p>
      </div>

      {/* Card */}
      <section className="border-border bg-bg w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        {/* Organization ID */}
        <div className="p-[var(--nope-card-padding)]">
          <label htmlFor="productive-org-id" className="text-text-secondary mb-1.5 block text-xs font-medium">
            Organization ID
          </label>
          <input
            id="productive-org-id"
            type="text"
            value={orgId}
            onChange={e => setOrgId(e.target.value)}
            placeholder="12345"
            disabled={tokenState === 'connected'}
            className="input w-full"
          />
          <p className="text-text-tertiary mt-1.5 text-xs">
            The number in your URL: <code className="code-inline">app.productive.io/12345/…</code>
          </p>
        </div>

        {/* Divider */}
        <div className="border-border border-t" />

        {/* API Token */}
        <div className="p-[var(--nope-card-padding)]">
          <label htmlFor="productive-api-token" className="text-text-secondary mb-1.5 block text-xs font-medium">
            API Token
          </label>

          {tokenState === 'connected' ? (
            /* Connected state — masked token + edit + delete */
            <div>
              <div className="flex items-center gap-[var(--nope-space-sm)]">
                <input
                  type="text"
                  value={maskedToken}
                  readOnly
                  className="input flex-1"
                  style={{ borderColor: 'var(--nope-input-border-success)' }}
                />
                {/* Edit (pencil) */}
                <button
                  type="button"
                  onClick={handleEdit}
                  title="Change token"
                  className="border-border bg-bg text-text-secondary hover:bg-bg-secondary flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-[var(--nope-radius-md)] border transition-colors">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M13.748 20.25H20.25M3.75 16.072l9.713-9.713a2.625 2.625 0 013.713 3.712L7.463 19.784a1 1 0 01-.513.275l-3.303.627.628-3.303a1 1 0 01.275-.512z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {/* Delete (trash) */}
                <button
                  type="button"
                  onClick={handleDisconnect}
                  title="Disconnect"
                  className="border-border bg-bg flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-[var(--nope-radius-md)] border transition-colors"
                  style={{ color: 'var(--nope-accent-red)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--nope-accent-red-10)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M3.75 6.75h16.5M9.75 3.75h4.5M19.5 6.75l-.891 12.45a1.875 1.875 0 01-1.872 1.8H7.263a1.875 1.875 0 01-1.872-1.8L4.5 6.75"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
              {/* Connected info */}
              <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-green-400" />
                <span className="text-text-secondary text-xs">
                  <strong className="text-text-primary font-medium">{displayName}</strong>
                  {orgId && ` · ${orgId}`}
                </span>
              </div>
            </div>
          ) : (
            /* Not connected — input + connect button */
            <div>
              <div className="flex gap-[var(--nope-space-sm)]">
                <input
                  id="productive-api-token"
                  type="password"
                  value={apiToken}
                  onChange={e => {
                    setApiToken(e.target.value);
                    if (tokenState === 'error') setTokenState('default');
                  }}
                  onKeyDown={e => e.key === 'Enter' && void handleConnect()}
                  placeholder="Your Productive API token"
                  disabled={tokenState === 'validating'}
                  className="input flex-1"
                  style={tokenState === 'error' ? { borderColor: 'var(--nope-input-border-error)' } : undefined}
                />
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  disabled={tokenState === 'validating' || !orgId.trim() || !apiToken.trim()}
                  className="bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50">
                  {tokenState === 'validating' ? '…' : tokenState === 'error' ? 'Retry' : 'Connect'}
                </button>
              </div>
              {error && (
                <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
                  <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-red-400" />
                  <span className="text-accent-red text-xs">{error}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <small className="text-text-tertiary mt-[var(--nope-space-md)] block text-center text-xs leading-relaxed">
        Stored locally in Chrome&apos;s encrypted storage.
      </small>

      {/* Need help? */}
      <div className="border-border mt-[var(--nope-space-md)] w-full overflow-hidden rounded-[var(--nope-card-radius)] border">
        <button
          type="button"
          onClick={() => setHelpOpen(v => !v)}
          className="text-text-secondary hover:bg-bg-secondary flex w-full cursor-pointer items-center justify-between px-[var(--nope-card-padding)] py-3 text-left text-sm transition-colors">
          <span>Need help?</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            style={{ transform: helpOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 150ms ease' }}>
            <path
              d="M6.75 9.5L12 15.75L17.25 9.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {helpOpen && (
          <div className="border-border border-t px-[var(--nope-card-padding)] pb-[var(--nope-card-padding)] pt-3">
            <p className="text-text-tertiary mb-3 text-xs font-medium uppercase tracking-wider">
              How to find your Organization ID
            </p>
            <ol className="text-text-tertiary list-inside list-decimal space-y-1.5 text-xs">
              <li>
                Log in to Productive at <code className="code-inline">app.productive.io</code>
              </li>
              <li>The number after the domain in the URL is your Organization ID</li>
              <li>
                e.g. <code className="code-inline">app.productive.io/12345/…</code> → ID is{' '}
                <code className="code-inline">12345</code>
              </li>
            </ol>
            <p className="text-text-tertiary mb-3 mt-4 text-xs font-medium uppercase tracking-wider">
              How to generate an API token
            </p>
            <ol className="text-text-tertiary list-inside list-decimal space-y-1.5 text-xs">
              <li>
                Go to{' '}
                <a
                  href="https://app.productive.io/profile/api-integrations"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline underline-offset-2">
                  app.productive.io/profile/api-integrations
                </a>
              </li>
              <li>
                Click <code className="code-inline">Generate API token</code>
              </li>
              <li>
                Give it a label, e.g. <code className="code-inline">Visual Issue Reporter</code>
              </li>
              <li>Copy the token and paste it above</li>
            </ol>
          </div>
        )}
      </div>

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
