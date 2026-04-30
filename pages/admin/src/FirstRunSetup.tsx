import { workspaceApi } from './lib/workspaceApi';
import { FormField, SettingsCard, StatusDot } from '@extension/ui';
import { useState } from 'react';

interface Props {
  onCreated: () => void;
}

// First-run setup: admin has an Agency subscription but no workspace yet.
// Step 1: pick a name. Step 2: connect Jira via OAuth (handled by background —
// START_JIRA_OAUTH message returns { cloudId, siteName, siteUrl }).
interface JiraSite {
  cloudId: string;
  name: string;
  url: string;
}

const FirstRunSetup = ({ onCreated }: Props) => {
  const [step, setStep] = useState<'name' | 'jira' | 'creating'>('name');
  const [name, setName] = useState('');
  const [jira, setJira] = useState<{ cloudId: string; siteName: string; siteUrl: string } | null>(null);
  const [candidateSites, setCandidateSites] = useState<JiraSite[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleConnectJira = async () => {
    setBusy(true);
    setError('');
    setCandidateSites(null);
    // Clear any stale mirrored result from a previous attempt so we know
    // the new attempt's output when we fall back to storage.
    await chrome.storage.local.remove('__lastJiraOauthResult');

    type OauthResult = {
      success: boolean;
      site?: JiraSite;
      sites?: JiraSite[];
      displayName?: string;
      error?: string;
    };

    const readMirror = async (): Promise<OauthResult | null> => {
      const { __lastJiraOauthResult } = await chrome.storage.local.get('__lastJiraOauthResult');
      return (__lastJiraOauthResult as OauthResult | undefined) ?? null;
    };

    try {
      console.log('[jira-oauth ui] sending START_JIRA_OAUTH');
      let res: OauthResult | undefined;
      try {
        res = (await chrome.runtime.sendMessage({ type: 'START_JIRA_OAUTH' })) as OauthResult | undefined;

        console.log('[jira-oauth ui] sendMessage resolved', res);
      } catch (sendErr) {
        console.warn('[jira-oauth ui] sendMessage threw', sendErr);
      }

      // MV3 service workers can drop the response mid-flight after a long
      // OAuth round-trip. Background mirrors the result to storage as
      // `__lastJiraOauthResult`; poll up to ~8s for it.
      if (!res) {
        console.log('[jira-oauth ui] response was empty, polling storage mirror…');
        for (let i = 0; i < 40; i++) {
          await new Promise(r => setTimeout(r, 200));
          const mirrored = await readMirror();
          if (mirrored) {
            res = mirrored;

            console.log('[jira-oauth ui] mirror resolved after', i * 200, 'ms', mirrored);
            break;
          }
        }
      }

      if (!res) {
        setError('Jira did not respond in time — try again.');
      } else if (!res.success) {
        setError(res.error ?? 'Jira sign-in failed');
      } else if (res.sites && res.sites.length > 1) {
        setCandidateSites(res.sites);
      } else if (res.site) {
        setJira({ cloudId: res.site.cloudId, siteName: res.site.name, siteUrl: res.site.url });
      } else {
        setError('Jira returned no accessible sites');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jira sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePickSite = async (cloudId: string) => {
    setBusy(true);
    setError('');
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'SELECT_JIRA_SITE',
        payload: { cloudId },
      })) as { success: boolean; site?: JiraSite; error?: string };
      if (!res?.success || !res.site) {
        setError(res?.error ?? 'Could not save site selection');
      } else {
        setJira({ cloudId: res.site.cloudId, siteName: res.site.name, siteUrl: res.site.url });
        setCandidateSites(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save site selection');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!jira) return;
    setStep('creating');
    setError('');
    try {
      await workspaceApi.create({
        name: name.trim(),
        cloudId: jira.cloudId,
        siteName: jira.siteName,
        siteUrl: jira.siteUrl,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace');
      setStep('jira');
    }
  };

  return (
    <SettingsCard title="Set up your workspace" status={jira ? 'green' : 'red'}>
      <div className="card-section card-section--divided">
        <FormField label="Workspace name">
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Studio N.O.P.E."
            className="input w-full"
            maxLength={120}
            disabled={busy || step === 'creating'}
          />
        </FormField>

        <div style={{ marginTop: 16 }}>
          <div
            className="text-xxs text-text-tertiary"
            style={{ textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
            Jira connection
          </div>
          {jira ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--nope-space-sm)',
                padding: '0 var(--nope-space-md)',
                height: 32,
                borderRadius: 'var(--nope-input-radius)',
                background: 'var(--nope-input-bg)',
                border: '1px solid var(--nope-input-border)',
                fontSize: 12,
              }}>
              <StatusDot status="green" />
              <span>
                Connected to <strong>{jira.siteName}</strong>
              </span>
            </div>
          ) : candidateSites ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="text-text-tertiary" style={{ fontSize: 11 }}>
                Your Atlassian account has access to {candidateSites.length} sites. Pick the one you want to use for
                this workspace.
              </span>
              {candidateSites.map(s => (
                <button
                  key={s.cloudId}
                  onClick={() => handlePickSite(s.cloudId)}
                  disabled={busy}
                  className="flex cursor-pointer items-center gap-[var(--nope-space-sm)] disabled:cursor-not-allowed"
                  style={{
                    justifyContent: 'flex-start',
                    padding: '10px 12px',
                    borderRadius: 'var(--nope-input-radius)',
                    background: 'var(--nope-input-bg)',
                    border: '1px solid var(--nope-input-border)',
                    fontSize: 13,
                    color: 'var(--nope-text-primary)',
                    textAlign: 'left',
                    minWidth: 0,
                  }}
                  onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--nope-accent)')}
                  onMouseLeave={e =>
                    ((e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--nope-input-border)')
                  }>
                  <span
                    aria-hidden
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: 'var(--nope-accent)',
                      boxShadow: '0 0 6px var(--nope-accent)',
                      flex: 'none',
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 13 }}>{s.name}</strong>
                    <span className="truncate text-text-tertiary" style={{ fontSize: 11 }}>
                      {s.url}
                    </span>
                  </div>
                </button>
              ))}
              <button
                onClick={handleConnectJira}
                disabled={busy}
                className="cursor-pointer disabled:cursor-not-allowed"
                style={{
                  alignSelf: 'flex-start',
                  padding: 0,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--nope-text-tertiary)',
                  fontSize: 11,
                  textDecoration: 'underline',
                  textUnderlineOffset: 2,
                }}>
                Use a different Atlassian account
              </button>
            </div>
          ) : (
            <button
              onClick={handleConnectJira}
              disabled={busy}
              className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
              style={{
                height: 32,
                padding: '0 var(--nope-space-md)',
                borderRadius: 'var(--nope-input-radius)',
                background: 'var(--nope-text-primary)',
                color: 'var(--nope-bg)',
                border: 'none',
                fontSize: 12,
                fontWeight: 500,
              }}>
              {busy ? 'Opening Atlassian…' : 'Sign in with Atlassian'}
            </button>
          )}
        </div>

        <div style={{ marginTop: 20 }}>
          <button
            onClick={handleCreate}
            disabled={!name.trim() || !jira || step === 'creating'}
            className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
            style={{
              height: 36,
              padding: '0 var(--nope-space-lg)',
              borderRadius: 'var(--nope-input-radius)',
              background: name.trim() && jira ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
              color: name.trim() && jira ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
              border: 'none',
              fontSize: 13,
              fontWeight: 500,
            }}>
            {step === 'creating' ? 'Creating workspace…' : 'Create workspace'}
          </button>
        </div>

        {error && (
          <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
            <StatusDot status="red" />
            <span className="text-xs text-accent-red">{error}</span>
          </div>
        )}
      </div>
    </SettingsCard>
  );
};

export { FirstRunSetup };
