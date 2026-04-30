import DotGridBackground from './components/DotGridBackground';
import { Footer } from './components/Footer';
import { initTheme } from './lib/applyTheme';
import { useEffect, useState } from 'react';

const ACTIVATE_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';
// Path stays `create-workspace` for backward compatibility with the deployed
// Edge Function. Semantically it both creates *and* configures the workspace
// integration, depending on whether one already exists.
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
  const { 'auth.jwt': stored } = (await chrome.storage.local.get('auth.jwt')) as { 'auth.jwt'?: string };
  if (stored) return stored;
  // JWT missing (rare — extension reinstall or manual storage wipe). Reactivate
  // with the stored email/key pair to mint a fresh one.
  const {
    'auth.email': email,
    'auth.key': key,
    'auth.deviceId': deviceId,
  } = (await chrome.storage.local.get(['auth.email', 'auth.key', 'auth.deviceId'])) as {
    'auth.email'?: string;
    'auth.key'?: string;
    'auth.deviceId'?: string;
  };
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

// Poll storage for the OAuth result — MV3 service workers can drop
// sendMessage responses mid-flight after a long Atlassian round-trip.
const readOauthMirror = async (): Promise<OauthResult | null> => {
  const { __lastJiraOauthResult } = await chrome.storage.local.get('__lastJiraOauthResult');
  return (__lastJiraOauthResult as OauthResult | undefined) ?? null;
};

const GlitchesMark = () => (
  <img
    src="./icon-128.png"
    alt="Glitches"
    width={48}
    height={48}
    className="mb-[var(--nope-space-lg)] rounded-[var(--nope-radius-md)]"
  />
);

const WorkspaceSetupApp = () => {
  const [name, setName] = useState('');
  const [sites, setSites] = useState<JiraSite[] | null>(null);
  const [selectedSite, setSelectedSite] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => initTheme(), []);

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
        // sendMessage may throw if the worker was torn down — fall through to mirror poll.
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
        body: JSON.stringify({ name, cloudId: site.cloudId, siteName: site.name, siteUrl: site.url }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'configure_failed');
        return;
      }
      // Bust cached claims so the next entitlement read sees the new
      // workspace_site_url and the Jira tile on the onboarding connectors
      // step hides itself for workspace members.
      await chrome.storage.local.remove('auth.entitlementCache');
      window.location.replace(chrome.runtime.getURL('onboarding/index.html'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-bg font-sans">
      <DotGridBackground />

      <main className="relative z-[1] flex min-h-screen items-center justify-center px-6 pb-24 pt-16">
        <div className="fade-slide-in flex w-full max-w-xl flex-col items-center">
          <GlitchesMark />
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Finish setting up your workspace</h1>
          <p className="mt-[var(--nope-space-sm)] max-w-md text-center text-sm leading-relaxed text-text-secondary">
            Give your team workspace a name and connect your Jira site. Everyone who joins your workspace will file
            tickets against this site.
          </p>

          <section className="mt-[var(--nope-space-xl)] w-full overflow-hidden rounded-[var(--nope-card-radius)] border border-border bg-bg">
            <div className="border-b border-border p-[var(--nope-card-padding)]">
              <label htmlFor="workspace-name" className="mb-1.5 block text-sm font-medium text-text-secondary">
                Workspace name
              </label>
              <input
                id="workspace-name"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={120}
                placeholder="Studio N.O.P.E."
                className="input w-full"
              />
            </div>

            <div className="p-[var(--nope-card-padding)]">
              <label htmlFor="jira-site" className="mb-1.5 block text-sm font-medium text-text-secondary">
                Jira site
              </label>
              {!sites ? (
                <button id="jira-site" onClick={connectJira} disabled={connecting} className="btn btn-primary btn-full">
                  {connecting ? 'Opening Atlassian…' : 'Sign in with Atlassian'}
                </button>
              ) : sites.length === 1 ? (
                <div
                  id="jira-site"
                  className="flex items-center gap-[var(--nope-space-sm)] rounded-[var(--nope-input-radius)] border px-[var(--nope-space-md)] py-[var(--nope-space-sm)]"
                  style={{ borderColor: 'var(--nope-input-border)', background: 'var(--nope-input-bg)' }}>
                  <span
                    aria-hidden
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: 'var(--nope-accent-green)',
                      boxShadow: '0 0 6px var(--nope-accent-green)',
                    }}
                  />
                  <strong className="text-sm text-text-primary">{sites[0].name}</strong>
                  <span className="text-sm text-text-tertiary">({sites[0].url})</span>
                </div>
              ) : (
                <select
                  id="jira-site"
                  value={selectedSite ?? ''}
                  onChange={e => setSelectedSite(e.target.value)}
                  className="select w-full">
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
            </div>

            <div className="border-t border-border p-[var(--nope-card-padding)]">
              <button
                onClick={submit}
                disabled={!name || !selectedSite || submitting}
                className="btn btn-primary btn-full">
                {submitting ? 'Saving…' : 'Save and continue'}
              </button>
            </div>
          </section>

          {error && <p className="mt-[var(--nope-space-md)] text-sm text-accent-red">{error}</p>}

          <p className="mt-[var(--nope-space-lg)] text-center text-sm text-text-tertiary">
            You can change these later in the Admin dashboard.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default WorkspaceSetupApp;
