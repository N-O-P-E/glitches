import { useEffect, useState } from 'react';

const ACTIVATE_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';
// Note: this URL path (`create-workspace`) is retained for backward compatibility with
// the Edge Function deployment; the function itself now both creates AND configures.
const CONFIGURE_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/create-workspace';

type JiraSite = { cloudId: string; name: string; url: string; avatarUrl?: string };

type OauthResult = {
  success: boolean;
  site?: JiraSite;
  sites?: JiraSite[];
  displayName?: string;
  error?: string;
};

const getJwt = async (): Promise<string> => {
  const { 'auth.jwt': stored } = await chrome.storage.local.get('auth.jwt');
  if (stored) return stored;
  // Cached JWT missing (rare — reinstall?). Refresh by re-activating.
  const {
    'auth.email': email,
    'auth.key': key,
    'auth.deviceId': deviceId,
  } = await chrome.storage.local.get(['auth.email', 'auth.key', 'auth.deviceId']);
  if (!email || !key || !deviceId) throw new Error('not_authenticated');
  const res = await fetch(ACTIVATE_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, key, deviceId }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error('refresh_failed');
  await chrome.storage.local.set({
    'auth.jwt': json.token,
    'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
  });
  return json.token;
};

// Poll the mirrored OAuth result in storage — MV3 service workers can drop
// sendMessage responses mid-flight after a long Atlassian round-trip.
const readOauthMirror = async (): Promise<OauthResult | null> => {
  const { __lastJiraOauthResult } = await chrome.storage.local.get('__lastJiraOauthResult');
  return (__lastJiraOauthResult as OauthResult | undefined) ?? null;
};

const WorkspaceSetupApp = () => {
  const [name, setName] = useState('');
  const [sites, setSites] = useState<JiraSite[] | null>(null);
  const [selectedSite, setSelectedSite] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
      const claims = (cache as { claims?: { email?: string } } | undefined)?.claims;
      setName(claims?.email ? `${claims.email}'s workspace` : '');
    })();
  }, []);

  const connectJira = async () => {
    setConnecting(true);
    setError(null);
    await chrome.storage.local.remove('__lastJiraOauthResult');
    try {
      let res: OauthResult | undefined;
      try {
        res = (await chrome.runtime.sendMessage({ type: 'START_JIRA_OAUTH' })) as OauthResult | undefined;
      } catch {
        // sendMessage may throw if worker was torn down — fall through to mirror poll.
      }
      if (!res) {
        for (let i = 0; i < 40; i++) {
          await new Promise(r => setTimeout(r, 200));
          const mirrored = await readOauthMirror();
          if (mirrored) {
            res = mirrored;
            break;
          }
        }
      }
      if (!res) {
        setError('Jira did not respond in time — try again.');
      } else if (!res.success) {
        setError(res.error ?? 'Jira sign-in failed');
      } else if (res.sites && res.sites.length > 1) {
        setSites(res.sites);
      } else if (res.site) {
        setSites([res.site]);
        setSelectedSite(res.site.cloudId);
      } else {
        setError('Jira returned no accessible sites');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  };

  const submit = async () => {
    if (!name || !selectedSite || !sites) return;
    setSubmitting(true);
    setError(null);
    const site = sites.find(s => s.cloudId === selectedSite);
    if (!site) {
      setError('Selected site not found');
      setSubmitting(false);
      return;
    }
    try {
      const jwt = await getJwt();
      const res = await fetch(CONFIGURE_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          name,
          cloudId: site.cloudId,
          siteName: site.name,
          siteUrl: site.url,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'configure_failed');
        return;
      }
      // Bust the cached claims so the side panel refetches and sees
      // workspace_site_url populated on next entitlement check.
      await chrome.storage.local.remove('auth.entitlementCache');
      await chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') });
      const currentTab = await chrome.tabs.getCurrent();
      if (currentTab?.id) await chrome.tabs.remove(currentTab.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main style={pageStyle}>
      <div style={{ maxWidth: 560, width: '100%' }}>
        <h1 style={{ margin: '0 0 12px', fontSize: 32, fontWeight: 600 }}>Finish setting up your workspace</h1>
        <p style={{ color: '#a3a3a3', margin: '0 0 32px', lineHeight: 1.5 }}>
          Give your team workspace a name and connect your Jira site.
        </p>

        <label htmlFor="workspace-name" style={labelStyle}>
          Workspace name
        </label>
        <input id="workspace-name" value={name} onChange={e => setName(e.target.value)} style={inputStyle} />

        <label htmlFor="jira-site" style={{ ...labelStyle, marginTop: 24 }}>
          Jira site
        </label>
        {!sites ? (
          <button id="jira-site" onClick={connectJira} disabled={connecting} style={buttonStyle}>
            {connecting ? 'Opening Atlassian…' : 'Connect Atlassian'}
          </button>
        ) : sites.length === 1 ? (
          <div id="jira-site" style={sitePillStyle}>
            <strong>{sites[0].name}</strong> <span style={{ color: '#a3a3a3' }}>({sites[0].url})</span>
          </div>
        ) : (
          <select
            id="jira-site"
            value={selectedSite ?? ''}
            onChange={e => setSelectedSite(e.target.value)}
            style={{ ...inputStyle, appearance: 'auto' }}>
            <option value="" disabled>
              Choose a site…
            </option>
            {sites.map(s => (
              <option key={s.cloudId} value={s.cloudId}>
                {s.name} ({s.url})
              </option>
            ))}
          </select>
        )}

        <button
          onClick={submit}
          disabled={!name || !selectedSite || submitting}
          style={{ ...buttonStyle, marginTop: 32, width: '100%', opacity: !name || !selectedSite ? 0.5 : 1 }}>
          {submitting ? 'Saving…' : 'Save and continue'}
        </button>
        {error && <p style={{ color: '#ef4444', marginTop: 16, fontSize: 14 }}>{error}</p>}
      </div>
    </main>
  );
};

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 48,
  fontFamily: '-apple-system, system-ui, sans-serif',
  background: '#0a0a0a',
  color: '#fafafa',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 13,
  color: '#a3a3a3',
  margin: '0 0 8px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: 14,
  borderRadius: 8,
  border: '1px solid #404040',
  background: '#171717',
  color: '#fafafa',
  fontSize: 16,
  boxSizing: 'border-box',
};

const buttonStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: 'none',
  background: '#fafafa',
  color: '#0a0a0a',
  fontSize: 16,
  fontWeight: 600,
  cursor: 'pointer',
};

const sitePillStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: '1px solid #404040',
  background: '#171717',
  color: '#fafafa',
  fontSize: 14,
};

export default WorkspaceSetupApp;
