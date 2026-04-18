import { DangerZone } from './sections/DangerZone';
import { InvitesSection } from './sections/InvitesSection';
import { JiraSection } from './sections/JiraSection';
import { MembersSection } from './sections/MembersSection';
import { WorkspaceSection } from './sections/WorkspaceSection';
import type { WorkspaceConfigResponse } from '@extension/shared';

interface Props {
  config: WorkspaceConfigResponse;
  onChange: () => void;
}

const Dashboard = ({ config, onChange }: Props) => {
  if (!config.workspace) return null;
  const workspaceId = config.workspace.id;
  const isOwner = Boolean(config.isOwner);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <WorkspaceSection workspace={config.workspace} isOwner={isOwner} isFrozen={Boolean(config.isFrozen)} />
      <JiraSection workspaceId={workspaceId} integration={config.integration ?? null} onChange={onChange} />
      <MembersSection
        workspaceId={workspaceId}
        isOwner={isOwner}
        integration={config.integration ?? null}
        onChange={onChange}
      />
      <InvitesSection workspaceId={workspaceId} integration={config.integration ?? null} onChange={onChange} />
      <DangerZone
        workspaceId={workspaceId}
        workspaceName={config.workspace.name}
        isOwner={isOwner}
        onChange={onChange}
      />
    </div>
  );
};

export { Dashboard };
