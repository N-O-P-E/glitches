import { workspaceApi } from './lib/workspaceApi';
import { FormField, SettingsCard, StatusDot } from '@extension/ui';
import { useState } from 'react';

interface Props {
  onCreated: () => void;
}

// First-run setup: admin has an Agency subscription but no workspace yet.
// Step 1: pick a name. Step 2: connect Jira via OAuth (handled by background —
// START_JIRA_OAUTH message returns { cloudId, siteName, siteUrl }).
const FirstRunSetup = ({ onCreated }: Props) => {
  const [step, setStep] = useState<'name' | 'jira' | 'creating'>('name');
  const [name, setName] = useState('');
  const [jira, setJira] = useState<{ cloudId: string; siteName: string; siteUrl: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleConnectJira = async () => {
    setBusy(true);
    setError('');
    try {
      const res = (await chrome.runtime.sendMessage({ type: 'START_JIRA_OAUTH' })) as {
        success: boolean;
        site?: { cloudId: string; name: string; url: string };
        error?: string;
      };
      if (!res?.success || !res.site) {
        setError(res?.error ?? 'Jira sign-in failed');
      } else {
        setJira({ cloudId: res.site.cloudId, siteName: res.site.name, siteUrl: res.site.url });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jira sign-in failed');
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
            className="text-text-tertiary text-xxs"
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
            <span className="text-accent-red text-xs">{error}</span>
          </div>
        )}
      </div>
    </SettingsCard>
  );
};

export { FirstRunSetup };
