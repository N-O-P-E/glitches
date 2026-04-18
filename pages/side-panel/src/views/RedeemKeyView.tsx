import { redeemKey } from '../lib/backendClient';
import { useState } from 'react';

type Props = { accessToken: string; onSuccess: () => void; onCancel: () => void };

export const RedeemKeyView = ({ accessToken, onSuccess, onCancel }: Props) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setError(null);
    setPending(true);
    try {
      await redeemKey({ googleAccessToken: accessToken, key });
      onSuccess();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code === 'invalid_or_redeemed' ? 'This key is invalid or already redeemed.' : String(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="sidepanel-empty-state">
      <div className="sidepanel-empty-state-icon-wrap">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <circle cx="8.5" cy="12" r="3.75" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M12.25 12H20.25M17.25 12V15.25M19.75 12V14.25"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h2 className="sidepanel-empty-state-title">Redeem license key</h2>
      <p className="sidepanel-empty-state-text">Enter the key you received by email.</p>
      <input
        placeholder="NOPE-XXXX-XXXX-XXXX"
        value={key}
        onChange={e => setKey(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && key.trim() && !pending) void submit();
        }}
        style={{
          height: 36,
          width: 260,
          padding: '0 12px',
          borderRadius: 'var(--nope-radius-md)',
          border: '1px solid var(--nope-input-border)',
          background: 'var(--nope-input-bg)',
          color: 'var(--nope-text-primary)',
          fontSize: 13,
          fontFamily: 'var(--font-mono, ui-monospace, monospace)',
          textAlign: 'center',
          letterSpacing: 1,
          marginBottom: 12,
          outline: 'none',
        }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={submit}
          disabled={pending || !key.trim()}
          className="sidepanel-empty-state-btn"
          style={{ opacity: pending || !key.trim() ? 0.5 : 1 }}>
          {pending ? 'Redeeming…' : 'Redeem'}
        </button>
        <button
          onClick={onCancel}
          disabled={pending}
          style={{
            height: 36,
            padding: '0 20px',
            border: '1px solid var(--nope-input-border)',
            borderRadius: 'var(--nope-radius-md)',
            background: 'transparent',
            color: 'var(--nope-text-secondary)',
            fontSize: 13,
            fontWeight: 'var(--nope-font-medium)',
            cursor: pending ? 'not-allowed' : 'pointer',
          }}>
          Cancel
        </button>
      </div>
      {error && (
        <p
          style={{
            marginTop: 12,
            color: 'var(--nope-accent-red)',
            fontSize: 12,
            maxWidth: 260,
            textAlign: 'center',
          }}>
          {error}
        </p>
      )}
    </section>
  );
};
