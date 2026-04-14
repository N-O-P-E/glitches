import { AccordionRow, SettingsCard } from '@extension/ui';
import { forwardRef, useState, useEffect, useCallback } from 'react';

const ProductiveCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [connected, setConnected] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [maskedToken, setMaskedToken] = useState('');
  const [orgId, setOrgId] = useState('');
  const [cardKey, setCardKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [apiTokenInput, setApiTokenInput] = useState('');
  const [orgIdInput, setOrgIdInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(['productiveApiToken', 'productiveOrgId', 'productiveUser'], result => {
      const token = result.productiveApiToken as string | undefined;
      const org = result.productiveOrgId as string | undefined;
      const user = result.productiveUser as string | undefined;
      if (token && org) {
        setConnected(true);
        setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setOrgId(org);
        if (user) setDisplayName(user);
      }
    });
  }, []);

  const handleConnect = useCallback(async () => {
    if (!apiTokenInput.trim() || !orgIdInput.trim()) return;
    setValidating(true);
    setError('');
    const res = (await chrome.runtime.sendMessage({
      type: 'VALIDATE_PRODUCTIVE_TOKEN',
      payload: { apiToken: apiTokenInput.trim(), orgId: orgIdInput.trim() },
    })) as { success: boolean; displayName?: string; error?: string };

    if (res?.success) {
      setConnected(true);
      setDisplayName(res.displayName ?? '');
      setMaskedToken(`${apiTokenInput.trim().slice(0, 4)}····${apiTokenInput.trim().slice(-4)}`);
      setOrgId(orgIdInput.trim());
      setEditing(false);
      setApiTokenInput('');
      setOrgIdInput('');
    } else {
      setError(res?.error ?? 'Authentication failed');
    }
    setValidating(false);
  }, [apiTokenInput, orgIdInput]);

  const handleDisconnect = () => {
    chrome.runtime.sendMessage({ type: 'REMOVE_PRODUCTIVE_TOKEN' }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
    setConnected(false);
    setDisplayName('');
    setMaskedToken('');
    setOrgId('');
    setApiTokenInput('');
    setOrgIdInput('');
    setError('');
    setEditing(false);
    setCardKey(k => k + 1);
  };

  const showForm = !connected || editing;

  return (
    <section ref={ref} key={`productive-${cardKey}`}>
      <SettingsCard
        title="Productive"
        status={connected ? 'green' : 'red'}
        headerRight={
          <span className="text-text-tertiary text-xs">
            {connected ? (displayName ? `${displayName} · ${orgId}` : orgId) : 'Not connected'}
          </span>
        }>
        {/* Organization ID — always first */}
        <div className="card-section">
          <label className="create-issue-field-label" htmlFor="productive-org-id">
            Organization ID
          </label>
          <input
            id="productive-org-id"
            type="text"
            value={showForm ? orgIdInput : orgId}
            onChange={e => setOrgIdInput(e.target.value)}
            placeholder="12345"
            disabled={!showForm}
            className="input"
            style={{ width: '100%', opacity: !showForm ? 0.6 : 1 }}
          />
          <p className="text-text-tertiary" style={{ fontSize: 11, marginTop: 4 }}>
            Found in your URL:{' '}
            <code>
              app.productive.io/<strong>{orgId || '12345'}</strong>/…
            </code>
          </p>
        </div>

        {/* Divider */}
        <div className="card-section--divided" style={{ borderTop: '1px solid var(--nope-border)' }} />

        {/* API Token */}
        <div className="card-section">
          <label className="create-issue-field-label" htmlFor="productive-api-token">
            API Token
          </label>

          {connected && !editing ? (
            /* Connected state — masked token + edit + delete icon buttons */
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  value={maskedToken}
                  readOnly
                  className="input"
                  style={{ flex: 1, borderColor: 'var(--nope-input-border-success, var(--nope-accent-green))' }}
                />
                {/* Edit (pencil) */}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(true);
                    setOrgIdInput(orgId);
                  }}
                  title="Change credentials"
                  className="btn btn-secondary"
                  style={{ width: 36, height: 36, padding: 0, flexShrink: 0 }}>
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
                  className="btn btn-secondary"
                  style={{ width: 36, height: 36, padding: 0, flexShrink: 0, color: 'var(--status-error)' }}>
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
              {displayName && (
                <p className="text-text-tertiary" style={{ fontSize: 11, marginTop: 6 }}>
                  Connected as <strong style={{ color: 'var(--nope-text-secondary)' }}>{displayName}</strong>
                </p>
              )}
            </div>
          ) : (
            /* Not connected / editing — password input + connect */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="productive-api-token"
                  type="password"
                  value={apiTokenInput}
                  onChange={e => setApiTokenInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && void handleConnect()}
                  placeholder="your-api-token"
                  className="input"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  disabled={validating || !apiTokenInput.trim() || !orgIdInput.trim()}
                  className="btn btn-primary">
                  {validating ? 'Connecting…' : 'Connect'}
                </button>
                {editing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setApiTokenInput('');
                      setOrgIdInput('');
                      setError('');
                    }}
                    className="btn btn-secondary">
                    Cancel
                  </button>
                )}
              </div>
              {error && <p style={{ fontSize: 11, color: 'var(--status-error)', margin: 0 }}>{error}</p>}
            </div>
          )}
        </div>

        {/* Need help? — all instructions at the bottom */}
        <AccordionRow title="Need help?" open={helpOpen} onToggle={() => setHelpOpen(v => !v)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <p
                className="text-text-tertiary"
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  marginBottom: 6,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                Finding your Organization ID
              </p>
              <ol className="text-text-secondary text-xs" style={{ paddingLeft: 16, lineHeight: 1.7 }}>
                <li>
                  Log in at <code>app.productive.io</code>
                </li>
                <li>
                  The number in the URL is your Org ID — e.g.{' '}
                  <code>
                    app.productive.io/<strong>12345</strong>/…
                  </code>
                </li>
              </ol>
            </div>
            <div>
              <p
                className="text-text-tertiary"
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  marginBottom: 6,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                Generating an API token
              </p>
              <ol className="text-text-secondary text-xs" style={{ paddingLeft: 16, lineHeight: 1.7 }}>
                <li>
                  Go to{' '}
                  <a
                    href="https://app.productive.io/profile/api-integrations"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-primary underline underline-offset-2">
                    app.productive.io/profile/api-integrations
                  </a>
                </li>
                <li>
                  Click <strong>Generate API token</strong>
                </li>
                <li>
                  Give it a label like <code>Visual Issue Reporter</code>
                </li>
                <li>Copy the token and paste it above</li>
              </ol>
            </div>
          </div>
        </AccordionRow>
      </SettingsCard>
    </section>
  );
});

ProductiveCard.displayName = 'ProductiveCard';

export { ProductiveCard };
