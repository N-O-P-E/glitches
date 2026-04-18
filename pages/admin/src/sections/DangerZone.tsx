import { workspaceApi } from '../lib/workspaceApi';
import { AccordionRow, SettingsCard, StatusDot } from '@extension/ui';
import { useState } from 'react';

interface Props {
  workspaceId: string;
  workspaceName: string;
  isOwner: boolean;
  onChange: () => void;
}

const DangerZone = ({ workspaceId, workspaceName, isOwner, onChange }: Props) => {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!isOwner) return null;

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await workspaceApi.deleteWorkspace(workspaceId, confirm);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete workspace');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard title="Danger zone" status="red">
      <AccordionRow title="Delete workspace" open={open} onToggle={() => setOpen(o => !o)}>
        <div className="text-text-tertiary" style={{ fontSize: 12, marginBottom: 12 }}>
          Soft-deletes the workspace. Members immediately lose B2B access. Permanent deletion happens 30 days later.
          Type <code className="code-inline">{workspaceName}</code> to confirm.
        </div>
        <input
          type="text"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          placeholder={workspaceName}
          className="input w-full"
        />
        <button
          onClick={handleDelete}
          disabled={busy || confirm !== workspaceName}
          className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
          style={{
            marginTop: 12,
            height: 32,
            padding: '0 var(--nope-space-md)',
            borderRadius: 'var(--nope-input-radius)',
            background: confirm === workspaceName ? 'var(--nope-accent-red)' : 'var(--nope-input-bg)',
            color: confirm === workspaceName ? 'white' : 'var(--nope-text-tertiary)',
            border: 'none',
            fontSize: 12,
            fontWeight: 500,
          }}>
          {busy ? 'Deleting…' : 'Delete workspace'}
        </button>
        {error && (
          <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
            <StatusDot status="red" />
            <span className="text-accent-red text-xs">{error}</span>
          </div>
        )}
      </AccordionRow>
    </SettingsCard>
  );
};

export { DangerZone };
