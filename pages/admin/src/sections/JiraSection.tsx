import { workspaceApi } from '../lib/workspaceApi';
import { SettingsCard, StatusDot, Icon } from '@extension/ui';
import { useState } from 'react';
import type { WorkspaceIntegrationSummary } from '@extension/shared';

interface Props {
  workspaceId: string;
  integration: WorkspaceIntegrationSummary | null;
  onChange: () => void;
}

const JiraSection = ({ workspaceId, integration, onChange }: Props) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleConnect = async () => {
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
        return;
      }
      await workspaceApi.connectJira({
        workspaceId,
        cloudId: res.site.cloudId,
        siteName: res.site.name,
        siteUrl: res.site.url,
      });
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Jira');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnect Jira? All workspace members will be unable to file new tickets until you reconnect.'))
      return;
    setBusy(true);
    setError('');
    try {
      await workspaceApi.disconnectJira(workspaceId);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard
      title="Jira connection"
      status={integration ? 'green' : 'red'}
      headerRight={
        <span className="text-text-tertiary text-xs">{integration ? integration.siteName : 'Not connected'}</span>
      }>
      <div className="card-section card-section--divided">
        {integration ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--nope-space-sm)' }}>
            <div
              className="flex flex-1 items-center gap-[var(--nope-space-sm)]"
              style={{
                height: 32,
                padding: '0 var(--nope-space-md)',
                borderRadius: 'var(--nope-input-radius)',
                background: 'var(--nope-input-bg)',
                border: '1px solid var(--nope-input-border)',
                fontSize: 12,
              }}>
              <StatusDot status="green" />
              <span>
                <strong>{integration.siteName}</strong>
                <span className="text-text-tertiary"> · {integration.siteUrl}</span>
              </span>
            </div>
            <button
              onClick={handleDisconnect}
              disabled={busy}
              title="Disconnect Jira"
              className="btn btn-secondary flex items-center justify-center disabled:cursor-not-allowed"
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
          </div>
        ) : (
          <button
            onClick={handleConnect}
            disabled={busy}
            className="flex cursor-pointer items-center justify-center gap-[var(--nope-space-sm)] disabled:cursor-not-allowed"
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

export { JiraSection };
