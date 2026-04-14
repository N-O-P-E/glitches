import { AccordionRow, FormField, Icon, SettingsCard } from '@extension/ui';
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
          <span className="text-text-tertiary text-xs">{connected ? displayName || 'Connected' : 'Not connected'}</span>
        }>
        {/* Organization ID — always first */}
        <div className="card-section">
          <FormField
            label="Organization ID"
            htmlFor="productive-org-id"
            subtitle={
              !connected ? (
                <>
                  Found in your URL:{' '}
                  <code>
                    app.productive.io/<strong>12345</strong>/…
                  </code>
                </>
              ) : undefined
            }>
            <input
              id="productive-org-id"
              type="text"
              value={showForm ? orgIdInput : orgId}
              onChange={e => setOrgIdInput(e.target.value)}
              placeholder="12345"
              disabled={!showForm}
              className="input w-full"
              style={{ opacity: !showForm ? 0.6 : 1 }}
            />
          </FormField>
        </div>

        {/* Divider */}
        <div className="card-section--divided" style={{ borderTop: '1px solid var(--nope-border)' }} />

        {/* API Token */}
        <div className="card-section">
          <FormField label="Personal access token" htmlFor="productive-api-token">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                id="productive-api-token"
                type={connected && !editing ? 'text' : 'password'}
                value={connected && !editing ? maskedToken : apiTokenInput}
                onChange={e => {
                  setApiTokenInput(e.target.value);
                  if (error) setError('');
                }}
                onKeyDown={e => e.key === 'Enter' && !connected && void handleConnect()}
                placeholder="your-api-token"
                disabled={connected && !editing}
                className="input"
                style={{ flex: 1, ...(error ? { borderColor: 'var(--nope-input-border-error)' } : undefined) }}
              />
              {connected && !editing ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setOrgIdInput(orgId);
                    }}
                    title="Change credentials"
                    className="btn btn-secondary flex items-center justify-center"
                    style={{
                      height: 32,
                      width: 32,
                      padding: 0,
                      borderRadius: 'var(--nope-input-radius)',
                      flexShrink: 0,
                      background: 'var(--nope-input-bg)',
                    }}>
                    <Icon name="edit" size="sm" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    title="Remove token"
                    className="btn btn-secondary flex items-center justify-center"
                    style={{
                      height: 32,
                      width: 32,
                      padding: 0,
                      borderRadius: 'var(--nope-input-radius)',
                      flexShrink: 0,
                      color: 'var(--nope-accent-red)',
                    }}>
                    <Icon name="trash" size="sm" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleConnect()}
                    disabled={validating || !apiTokenInput.trim() || !orgIdInput.trim()}
                    title="Connect"
                    className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
                    style={{
                      height: 32,
                      width: 32,
                      padding: 0,
                      borderRadius: 'var(--nope-input-radius)',
                      flexShrink: 0,
                      background:
                        apiTokenInput.trim() && orgIdInput.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                      border: apiTokenInput.trim() && orgIdInput.trim() ? 'none' : '1px solid var(--nope-input-border)',
                      color: apiTokenInput.trim() && orgIdInput.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                    }}>
                    {validating ? (
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
                    ) : (
                      <Icon name="check" size="sm" />
                    )}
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
                      title="Cancel"
                      className="btn btn-secondary flex items-center justify-center"
                      style={{
                        height: 32,
                        width: 32,
                        padding: 0,
                        borderRadius: 'var(--nope-input-radius)',
                        flexShrink: 0,
                      }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  )}
                </>
              )}
            </div>
            {error && <p style={{ fontSize: 11, color: 'var(--nope-accent-red)', margin: '6px 0 0' }}>{error}</p>}
            {connected && !editing && displayName && (
              <p className="text-text-tertiary" style={{ fontSize: 11, marginTop: 6 }}>
                Connected as <strong style={{ color: 'var(--nope-text-secondary)' }}>{displayName}</strong>
              </p>
            )}
          </FormField>
        </div>

        {/* Need help? — only shown when not yet connected */}
        {!connected && (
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
        )}
      </SettingsCard>
    </section>
  );
});

ProductiveCard.displayName = 'ProductiveCard';

export { ProductiveCard };
