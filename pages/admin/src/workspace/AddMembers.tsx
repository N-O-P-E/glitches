// AddMembers — admin adds employees or clients to the workspace in one batch.
// Each successful add triggers an activation email (handled server-side). The
// component itself hits the Edge Function directly with the entitlement JWT in
// the Authorization header — no background proxy, since options-area React
// pages already have storage access.

import { useState } from 'react';

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/workspace-add-members';

type Role = 'employee' | 'client';

interface ResultRow {
  email: string;
  status: string;
  error?: string;
}

interface Props {
  workspaceId: string;
  seatsUsed: number;
  seatLimit: number;
  onAdded: () => void;
}

const textareaStyle: React.CSSProperties = {
  width: '100%',
  padding: 10,
  borderRadius: 'var(--nope-input-radius)',
  border: '1px solid var(--nope-input-border)',
  background: 'var(--nope-input-bg)',
  color: 'var(--nope-text-primary)',
  fontFamily: 'ui-monospace, monospace',
  fontSize: 13,
};

const AddMembers = ({ workspaceId, seatsUsed, seatLimit, onAdded }: Props) => {
  const [emailsText, setEmailsText] = useState('');
  const [role, setRole] = useState<Role>('employee');
  const [jiraProjectKey, setJiraProjectKey] = useState('');
  const [jiraProjectName, setJiraProjectName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<ResultRow[] | null>(null);
  const [error, setError] = useState<string>('');

  const emails = emailsText
    .split(/[\n,]/)
    .map(s => s.trim())
    .filter(Boolean);
  const remaining = Math.max(0, seatLimit - seatsUsed);
  const willAdd = Math.min(emails.length, remaining);

  const submit = async () => {
    if (emails.length === 0) return;
    setSubmitting(true);
    setResults(null);
    setError('');
    try {
      const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
      if (!jwt) throw new Error('not_authenticated');
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          workspaceId,
          members: emails.map(email => ({
            email,
            role,
            assignedJiraProjectKey: role === 'client' ? jiraProjectKey : undefined,
            assignedJiraProjectName: role === 'client' ? jiraProjectName : undefined,
          })),
        }),
      });
      const json = (await res.json()) as { results?: ResultRow[]; error?: string };
      if (!res.ok) {
        setError(json.error ?? `http_${res.status}`);
        return;
      }
      setResults(json.results ?? []);
      if (json.results?.some(r => r.status === 'added')) {
        setEmailsText('');
        onAdded();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Add members</h3>
      <textarea
        placeholder="email@address.com, one per line or comma-separated"
        value={emailsText}
        onChange={e => setEmailsText(e.target.value)}
        rows={4}
        style={textareaStyle}
      />
      <div style={{ display: 'flex', gap: 12, marginTop: 4, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Role{' '}
          <select value={role} onChange={e => setRole(e.target.value as Role)} className="input">
            <option value="employee">Employee</option>
            <option value="client">External (client)</option>
          </select>
        </label>
        {role === 'client' && (
          <>
            <input
              className="input"
              placeholder="Jira project key"
              value={jiraProjectKey}
              onChange={e => setJiraProjectKey(e.target.value)}
            />
            <input
              className="input"
              placeholder="Jira project name"
              value={jiraProjectName}
              onChange={e => setJiraProjectName(e.target.value)}
            />
          </>
        )}
      </div>
      <button
        onClick={() => void submit()}
        disabled={emails.length === 0 || (role === 'client' && !jiraProjectKey) || submitting}
        className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
        style={{
          marginTop: 8,
          alignSelf: 'flex-start',
          height: 32,
          padding: '0 var(--nope-space-md)',
          borderRadius: 'var(--nope-input-radius)',
          background: 'var(--nope-text-primary)',
          color: 'var(--nope-bg)',
          border: 'none',
          fontSize: 12,
          fontWeight: 500,
        }}>
        {submitting ? 'Adding…' : `Add ${willAdd} member${willAdd === 1 ? '' : 's'}`}
      </button>
      {emails.length > remaining && (
        <p style={{ color: 'var(--nope-accent-orange, #f59e0b)', fontSize: 12, margin: 0 }}>
          Only {remaining} seat{remaining === 1 ? '' : 's'} remaining. {emails.length - remaining} email
          {emails.length - remaining === 1 ? '' : 's'} will be skipped.
        </p>
      )}
      {error && (
        <p className="text-accent-red" style={{ fontSize: 12, margin: 0 }}>
          {error}
        </p>
      )}
      {results && results.length > 0 && (
        <ul style={{ fontSize: 12, margin: 0, paddingLeft: 16, color: 'var(--nope-text-secondary)' }}>
          {results.map(r => (
            <li key={r.email}>
              {r.email} — {r.status}
              {r.error ? ` (${r.error})` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default AddMembers;
export { AddMembers };
