import { SettingsCard, StatusDot } from '@extension/ui';
import type { WorkspaceSummary } from '@extension/shared';

interface Props {
  workspace: WorkspaceSummary;
  isOwner: boolean;
  isFrozen: boolean;
}

const PLAN_STATUS_TONE: Record<WorkspaceSummary['plan_status'], 'green' | 'yellow' | 'red'> = {
  trialing: 'green',
  active: 'green',
  past_due: 'yellow',
  canceled: 'red',
};

const WorkspaceSection = ({ workspace, isOwner, isFrozen }: Props) => {
  const statusTone = PLAN_STATUS_TONE[workspace.plan_status];
  return (
    <SettingsCard
      title="Workspace"
      status={isFrozen ? 'red' : statusTone === 'green' ? 'green' : 'red'}
      headerRight={
        <span className="text-text-tertiary text-xs">
          {workspace.plan_status}
          {isOwner ? ' · owner' : ''}
        </span>
      }>
      <div className="card-section card-section--divided">
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>{workspace.name}</div>
        <div className="text-text-tertiary" style={{ fontSize: 12 }}>
          Plan: <strong>Agency</strong> · seat limit {workspace.seat_limit}
        </div>
        {isFrozen && (
          <div
            className="mt-[var(--nope-space-md)] flex items-center gap-[var(--nope-space-sm)]"
            style={{
              padding: 'var(--nope-space-sm) var(--nope-space-md)',
              borderRadius: 'var(--nope-input-radius)',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }}>
            <StatusDot status="red" />
            <span className="text-accent-red text-xs">
              Workspace is frozen. Reactivate your Agency subscription to restore new invites and role changes.
            </span>
          </div>
        )}
      </div>
    </SettingsCard>
  );
};

export { WorkspaceSection };
