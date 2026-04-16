import { workspaceApi } from '../lib/workspaceApi';
import { FormField, Icon, SettingsCard, StatusDot } from '@extension/ui';
import { useCallback, useEffect, useState } from 'react';
import type { WorkspaceIntegrationSummary, WorkspaceInviteRow } from '@extension/shared';

interface Props {
  workspaceId: string;
  integration: WorkspaceIntegrationSummary | null;
  onChange: () => void;
}

// The invite form fetches the admin's Jira project list directly (uses their
// local OAuth token). This keeps the backend out of the Jira token custody story.
const fetchAdminJiraProjects = async (cloudId: string): Promise<Array<{ key: string; name: string }>> => {
  const res = (await chrome.runtime.sendMessage({
    type: 'FETCH_WORKSPACE_JIRA_PROJECTS',
    cloudId,
  })) as { ok: boolean; projects?: Array<{ key: string; name: string }>; error?: string };
  if (!res?.ok) throw new Error(res?.error ?? 'Could not load Jira projects');
  return res.projects ?? [];
};

const InvitesSection = ({ workspaceId, integration, onChange }: Props) => {
  const [invites, setInvites] = useState<WorkspaceInviteRow[] | null>(null);
  const [projects, setProjects] = useState<Array<{ key: string; name: string }>>([]);
  const [role, setRole] = useState<'employee' | 'client'>('client');
  const [projectKey, setProjectKey] = useState('');
  const [emailsText, setEmailsText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    try {
      const { invites } = await workspaceApi.listInvites(workspaceId);
      setInvites(invites);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load invites');
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  useEffect(() => {
    if (!integration) return;
    void fetchAdminJiraProjects(integration.cloudId)
      .then(setProjects)
      .catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, [integration]);

  const handleGenerate = async () => {
    setError('');
    const emails = emailsText
      .split(/[\s,;]+/)
      .map(e => e.trim().toLowerCase())
      .filter(e => e.includes('@'));
    if (emails.length === 0) {
      setError('Enter at least one valid email');
      return;
    }
    if (role === 'client' && !projectKey) {
      setError('Pick a project for client invites');
      return;
    }
    const selectedProject = projects.find(p => p.key === projectKey);

    setBusy(true);
    try {
      await workspaceApi.createInvite({
        workspaceId,
        role,
        allowedEmails: emails,
        projectKey: role === 'client' ? projectKey : undefined,
        projectName: role === 'client' ? selectedProject?.name : undefined,
      });
      setEmailsText('');
      await loadInvites();
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invite');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke this invite? The link will stop working immediately.')) return;
    try {
      await workspaceApi.revokeInvite(id);
      await loadInvites();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke');
    }
  };

  const handleCopy = async (invite: WorkspaceInviteRow) => {
    await navigator.clipboard.writeText(invite.url);
    setCopiedInviteId(invite.id);
    setTimeout(() => setCopiedInviteId(null), 2000);
  };

  return (
    <SettingsCard
      title="Invites"
      status="green"
      headerRight={
        <span className="text-text-tertiary text-xs">
          {invites ? `${invites.filter(i => !i.revokedAt).length} active` : 'loading…'}
        </span>
      }>
      {/* Create form */}
      <div className="card-section card-section--divided">
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="radio" checked={role === 'client'} onChange={() => setRole('client')} />
            Client (locked to one project)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="radio" checked={role === 'employee'} onChange={() => setRole('employee')} />
            Employee (full access)
          </label>
        </div>

        {role === 'client' && (
          <FormField label="Project">
            <select
              value={projectKey}
              onChange={e => setProjectKey(e.target.value)}
              className="input w-full"
              disabled={!integration || projects.length === 0}>
              <option value="">{projects.length === 0 ? 'Loading projects…' : 'Pick a project'}</option>
              {projects.map(p => (
                <option key={p.key} value={p.key}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}

        <FormField label="Emails">
          <textarea
            value={emailsText}
            onChange={e => setEmailsText(e.target.value)}
            placeholder="alice@acme.com, bob@acme.com"
            className="input w-full"
            rows={3}
            style={{ resize: 'vertical', fontFamily: 'inherit' }}
          />
          <div className="text-text-tertiary" style={{ fontSize: 11, marginTop: 6 }}>
            Comma-, space-, or newline-separated. Each email gets one slot on this invite link.
          </div>
        </FormField>

        <button
          onClick={handleGenerate}
          disabled={busy || !emailsText.trim() || (role === 'client' && !projectKey)}
          className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
          style={{
            marginTop: 12,
            height: 32,
            padding: '0 var(--nope-space-md)',
            borderRadius: 'var(--nope-input-radius)',
            background: 'var(--nope-text-primary)',
            color: 'var(--nope-bg)',
            border: 'none',
            fontSize: 12,
            fontWeight: 500,
          }}>
          {busy ? 'Generating…' : 'Generate invite link'}
        </button>

        {error && (
          <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
            <StatusDot status="red" />
            <span className="text-accent-red text-xs">{error}</span>
          </div>
        )}
      </div>

      {/* Existing invites list */}
      {invites && invites.length > 0 && (
        <div className="card-section card-section--divided">
          <div
            className="text-text-tertiary text-xxs"
            style={{ textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
            Invite links
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {invites.map(inv => (
              <div
                key={inv.id}
                style={{
                  padding: '10px 12px',
                  background: 'var(--nope-input-bg)',
                  border: '1px solid var(--nope-input-border)',
                  borderRadius: 'var(--nope-input-radius)',
                  fontSize: 12,
                  opacity: inv.revokedAt ? 0.5 : 1,
                }}>
                <div style={{ display: 'flex', gap: 'var(--nope-space-sm)', alignItems: 'center' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>
                      {inv.role}
                      {inv.projectKey && ` · ${inv.projectKey}`}
                      <span className="text-text-tertiary" style={{ fontWeight: 400 }}>
                        {' '}
                        · {inv.consumedByEmail.length}/{inv.allowedEmails.length} redeemed
                      </span>
                    </div>
                    <div
                      className="text-text-tertiary"
                      style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {inv.allowedEmails.join(', ')}
                    </div>
                  </div>
                  {!inv.revokedAt && (
                    <>
                      <button
                        onClick={() => void handleCopy(inv)}
                        title="Copy link"
                        className="btn btn-secondary flex items-center justify-center"
                        style={{
                          height: 28,
                          padding: '0 10px',
                          fontSize: 11,
                          borderRadius: 'var(--nope-input-radius)',
                        }}>
                        {copiedInviteId === inv.id ? 'Copied' : 'Copy link'}
                      </button>
                      <button
                        onClick={() => void handleRevoke(inv.id)}
                        title="Revoke"
                        className="btn btn-secondary flex items-center justify-center"
                        style={{
                          height: 28,
                          width: 28,
                          padding: 0,
                          borderRadius: 'var(--nope-input-radius)',
                          color: 'var(--nope-accent-red)',
                        }}>
                        <Icon name="trash" size="sm" />
                      </button>
                    </>
                  )}
                  {inv.revokedAt && <span style={{ fontSize: 11 }}>revoked</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </SettingsCard>
  );
};

export { InvitesSection };
