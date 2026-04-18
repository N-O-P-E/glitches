import { workspaceApi } from '../lib/workspaceApi';
import { SettingsCard, Icon, StatusDot } from '@extension/ui';
import { useCallback, useEffect, useState } from 'react';
import type { WorkspaceIntegrationSummary, WorkspaceMemberRow } from '@extension/shared';

interface Props {
  workspaceId: string;
  isOwner: boolean;
  integration: WorkspaceIntegrationSummary | null;
  onChange: () => void;
}

const MembersSection = ({ workspaceId, isOwner, onChange }: Props) => {
  const [members, setMembers] = useState<WorkspaceMemberRow[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { members } = await workspaceApi.listMembers(workspaceId);
      setMembers(members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load members');
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRemove = async (email: string) => {
    if (!confirm(`Remove ${email} from the workspace?`)) return;
    try {
      await workspaceApi.removeMember(workspaceId, email);
      await load();
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove member');
    }
  };

  const handleTransfer = async (email: string) => {
    if (!confirm(`Transfer ownership to ${email}? This cannot be undone automatically.`)) return;
    try {
      await workspaceApi.transferOwnership(workspaceId, email);
      await load();
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not transfer ownership');
    }
  };

  return (
    <SettingsCard
      title="Members"
      status="green"
      headerRight={
        <span className="text-text-tertiary text-xs">{members ? `${members.length} total` : 'loading…'}</span>
      }>
      <div className="card-section card-section--divided">
        {members === null && <div className="text-text-tertiary text-xs">Loading…</div>}
        {members?.length === 0 && (
          <div className="text-text-tertiary text-xs">No members yet. Invite teammates or clients below.</div>
        )}
        {members && members.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {members.map(m => (
              <div
                key={m.email}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--nope-space-sm)',
                  padding: '8px 12px',
                  background: 'var(--nope-input-bg)',
                  borderRadius: 'var(--nope-input-radius)',
                  border: '1px solid var(--nope-input-border)',
                  fontSize: 12,
                }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.email}</div>
                  <div className="text-text-tertiary" style={{ fontSize: 11 }}>
                    {m.role}
                    {m.assignedProject && ` · ${m.assignedProject.key} (${m.assignedProject.name})`}
                    {m.isOwner && ' · owner'}
                  </div>
                </div>
                {!m.isOwner && (
                  <button
                    onClick={() => void handleRemove(m.email)}
                    title="Remove"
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
                )}
                {!m.isOwner && isOwner && m.role === 'admin' && (
                  <button
                    onClick={() => void handleTransfer(m.email)}
                    title="Transfer ownership"
                    className="btn btn-secondary"
                    style={{ height: 28, padding: '0 10px', fontSize: 11, borderRadius: 'var(--nope-input-radius)' }}>
                    Make owner
                  </button>
                )}
              </div>
            ))}
          </div>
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

export { MembersSection };
