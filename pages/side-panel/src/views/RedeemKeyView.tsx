// RedeemKeyView.tsx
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
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1>Redeem license key</h1>
      <input placeholder="NOPE-XXXX-XXXX-XXXX" value={key} onChange={e => setKey(e.target.value)} />
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={submit} disabled={pending || !key.trim()}>
          Redeem
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
};
