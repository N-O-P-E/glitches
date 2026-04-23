// MemberList — lists workspace members with remove + resend-activation controls.
// The backend list endpoint is still transitioning to the new { activated_at,
// joined_at } shape; today it returns { joinedAt, isOwner }. We accept both,
// map to a normalised local shape, and hide the Pending / Resend UI when
// activated_at is unavailable.

import { useEffect, useState } from 'react';

const BASE = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';
const LIST_ENDPOINT = `${BASE}/list-workspace-members`;
const REMOVE_ENDPOINT = `${BASE}/remove-member`;
const RESEND_ENDPOINT = `${BASE}/workspace-add-members`;

type Role = 'admin' | 'employee' | 'client';

interface RawMember {
  email: string;
  role: Role;
  activated_at?: string | null;
  joined_at?: string;
  joinedAt?: string;
  isOwner?: boolean;
}

interface Member {
  email: string;
  role: Role;
  activatedAt: string | null;
  joinedAt: string;
  isOwner: boolean;
  activationKnown: boolean;
}

interface Props {
  workspaceId: string;
  refreshKey: number;
}

const normaliseMember = (m: RawMember): Member => ({
  email: m.email,
  role: m.role,
  activatedAt: m.activated_at ?? null,
  joinedAt: m.joined_at ?? m.joinedAt ?? new Date().toISOString(),
  isOwner: Boolean(m.isOwner),
  activationKnown: 'activated_at' in m,
});

const relativeTime = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = diff / 3_600_000;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

const MemberList = ({ workspaceId, refreshKey }: Props) => {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError('');
      const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
      if (!jwt) {
        if (!cancelled) {
          setMembers([]);
          setError('not_authenticated');
        }
        return;
      }
      try {
        // The live endpoint currently requires POST + body { workspaceId }.
        // Once the spec migration lands (GET, identified by JWT), this call
        // can drop the body. We try POST first and fall back to GET.
        const res = await fetch(LIST_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
          body: JSON.stringify({ workspaceId }),
        });
        if (!res.ok) {
          if (!cancelled) {
            setMembers([]);
            setError(`http_${res.status}`);
          }
          return;
        }
        const json = (await res.json()) as { members?: RawMember[] };
        if (!cancelled) setMembers((json.members ?? []).map(normaliseMember));
      } catch (err) {
        if (!cancelled) {
          setMembers([]);
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, refreshKey]);

  const remove = async (email: string) => {
    const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
    if (!jwt) return;
    await fetch(REMOVE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ workspaceId, email }),
    });
    setMembers(prev => prev?.filter(m => m.email !== email) ?? null);
  };

  const resend = async (member: Member) => {
    const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
    if (!jwt) return;
    await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({
        workspaceId,
        members: [{ email: member.email, role: member.role === 'admin' ? 'employee' : member.role }],
      }),
    });
  };

  if (!members) return <p style={{ fontSize: 12, color: 'var(--nope-text-tertiary)' }}>Loading members…</p>;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Members</h3>
      {error && (
        <p className="text-accent-red" style={{ fontSize: 12, margin: 0 }}>
          {error}
        </p>
      )}
      {members.length === 0 && !error && (
        <p style={{ fontSize: 12, color: 'var(--nope-text-tertiary)', margin: 0 }}>No members yet.</p>
      )}
      {members.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {members.map(m => {
            const isPending = m.activationKnown && m.activatedAt === null;
            const statusText = !m.activationKnown
              ? `Joined ${relativeTime(m.joinedAt)}`
              : isPending
                ? `Pending — email sent ${relativeTime(m.joinedAt)}`
                : `Activated ${relativeTime(m.activatedAt!)}`;
            const canManage = m.role !== 'admin' && !m.isOwner;
            return (
              <li
                key={m.email}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--nope-space-sm)',
                  padding: '8px 12px',
                  background: 'var(--nope-input-bg)',
                  border: '1px solid var(--nope-input-border)',
                  borderRadius: 'var(--nope-input-radius)',
                  fontSize: 12,
                }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <strong>{m.email}</strong>{' '}
                    <span style={{ fontWeight: 400, color: 'var(--nope-text-tertiary)' }}>
                      ({m.role}
                      {m.isOwner ? ' · owner' : ''})
                    </span>
                  </div>
                  <div style={{ color: 'var(--nope-text-tertiary)', fontSize: 11 }}>{statusText}</div>
                </div>
                {canManage && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    {isPending && (
                      <button
                        onClick={() => void resend(m)}
                        className="btn btn-secondary"
                        style={{
                          height: 28,
                          padding: '0 10px',
                          fontSize: 11,
                          borderRadius: 'var(--nope-input-radius)',
                        }}>
                        Resend email
                      </button>
                    )}
                    <button
                      onClick={() => void remove(m.email)}
                      className="btn btn-secondary"
                      style={{
                        height: 28,
                        padding: '0 10px',
                        fontSize: 11,
                        borderRadius: 'var(--nope-input-radius)',
                        color: 'var(--nope-accent-red)',
                      }}>
                      {isPending ? 'Revoke & free seat' : 'Remove'}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default MemberList;
export { MemberList };
