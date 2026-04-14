import { AccordionRow, SettingsCard } from '@extension/ui';
import { forwardRef, useState, useEffect, useCallback } from 'react';

const ProductiveCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [connected, setConnected] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [maskedToken, setMaskedToken] = useState('');
  const [orgId, setOrgId] = useState('');
  const [cardKey, setCardKey] = useState(0);
  const [changingToken, setChangingToken] = useState(false);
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
      setChangingToken(false);
      setApiTokenInput('');
      setOrgIdInput('');
    } else {
      setError(res?.error ?? 'Authentication failed');
    }
    setValidating(false);
  }, [apiTokenInput, orgIdInput]);

  const handleDisconnect = () => {
    chrome.runtime.sendMessage({ type: 'REMOVE_PRODUCTIVE_TOKEN' }).catch(() => {});
    setConnected(false);
    setDisplayName('');
    setMaskedToken('');
    setOrgId('');
    setApiTokenInput('');
    setOrgIdInput('');
    setError('');
    setCardKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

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
        {connected && !changingToken ? (
          <div className="card-section">
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setChangingToken(true)} className="btn btn-secondary">
                Change token
              </button>
              <button type="button" onClick={handleDisconnect} className="btn btn-secondary">
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div className="card-section" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="create-issue-field-label" htmlFor="productive-api-token">
                API Token
              </label>
              <input
                id="productive-api-token"
                type="password"
                value={apiTokenInput}
                onChange={e => setApiTokenInput(e.target.value)}
                placeholder={maskedToken || 'your-api-token'}
                className="input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="create-issue-field-label" htmlFor="productive-org-id">
                Organization ID
              </label>
              <input
                id="productive-org-id"
                type="text"
                value={orgIdInput}
                onChange={e => setOrgIdInput(e.target.value)}
                placeholder={orgId || '12345'}
                className="input"
                style={{ width: '100%' }}
              />
              <p className="text-text-tertiary" style={{ fontSize: 11, marginTop: 4 }}>
                Found in your Productive URL:{' '}
                <code>
                  app.productive.io/<strong>{orgId || '12345'}</strong>/...
                </code>
              </p>
            </div>
            {error && <p style={{ fontSize: 11, color: 'var(--status-error)', margin: 0 }}>{error}</p>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={handleConnect}
                disabled={validating || !apiTokenInput.trim() || !orgIdInput.trim()}
                className="btn btn-primary">
                {validating ? 'Connecting…' : 'Connect'}
              </button>
              {changingToken && (
                <button
                  type="button"
                  onClick={() => {
                    setChangingToken(false);
                    setApiTokenInput('');
                    setOrgIdInput('');
                    setError('');
                  }}
                  className="btn btn-secondary">
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        <AccordionRow title="How to get your API token" open={helpOpen} onToggle={() => setHelpOpen(v => !v)}>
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
            <li>Copy the token and paste it above</li>
            <li>Your Organization ID is the number in your Productive URL</li>
          </ol>
        </AccordionRow>
      </SettingsCard>
    </section>
  );
});

ProductiveCard.displayName = 'ProductiveCard';

export { ProductiveCard };
