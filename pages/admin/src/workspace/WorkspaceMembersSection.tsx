// WorkspaceMembersSection — admin dashboard panel that combines the new
// `AddMembers` (email-key activation batch add) and `MemberList` (existing
// members, resend + revoke) components. Replaces the previous split of
// `MembersSection` + `InvitesSection` which were built around the old
// invite-token flow.

import { AddMembers } from './AddMembers';
import { MemberList } from './MemberList';
import { SettingsCard } from '@extension/ui';
import { useCallback, useEffect, useState } from 'react';

const SEAT_FETCH_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/list-workspace-members';

interface Props {
  workspaceId: string;
  seatLimit: number;
}

const WorkspaceMembersSection = ({ workspaceId, seatLimit }: Props) => {
  const [refreshKey, setRefreshKey] = useState(0);
  const [seatsUsed, setSeatsUsed] = useState<number | null>(null);

  const refreshSeats = useCallback(async () => {
    const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
    if (!jwt) {
      setSeatsUsed(0);
      return;
    }
    try {
      const res = await fetch(SEAT_FETCH_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({ workspaceId }),
      });
      if (!res.ok) {
        setSeatsUsed(0);
        return;
      }
      const json = (await res.json()) as { members?: unknown[] };
      setSeatsUsed(json.members?.length ?? 0);
    } catch {
      setSeatsUsed(0);
    }
  }, [workspaceId]);

  useEffect(() => {
    void refreshSeats();
  }, [refreshSeats, refreshKey]);

  return (
    <SettingsCard
      title="Members"
      status="green"
      headerRight={
        <span className="text-xs text-text-tertiary">
          {seatsUsed === null ? 'loading…' : `${seatsUsed}/${seatLimit} seats`}
        </span>
      }>
      <div className="card-section card-section--divided">
        <AddMembers
          workspaceId={workspaceId}
          seatsUsed={seatsUsed ?? 0}
          seatLimit={seatLimit}
          onAdded={() => setRefreshKey(k => k + 1)}
        />
      </div>
      <div className="card-section card-section--divided">
        <MemberList workspaceId={workspaceId} refreshKey={refreshKey} />
      </div>
    </SettingsCard>
  );
};

export { WorkspaceMembersSection };
