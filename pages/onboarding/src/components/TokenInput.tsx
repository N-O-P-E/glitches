import StatusDot from './StatusDot';
import { useEffect, useState } from 'react';

type TokenState = 'default' | 'validating' | 'connected' | 'error';

interface TokenInputProps {
  placeholder?: string;
  onConnect: (token: string) => Promise<{ success: boolean; username?: string; detail?: string; error?: string }>;
  connectedInfo?: { username: string; maskedToken: string; detail: string };
  onConnected?: () => void;
}

export default function TokenInput({
  placeholder = 'ghp_xxxxxxxxxxxx',
  onConnect,
  connectedInfo,
  onConnected,
}: TokenInputProps) {
  const [state, setState] = useState<TokenState>(connectedInfo ? 'connected' : 'default');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(connectedInfo);

  // Sync with prop when it loads async
  useEffect(() => {
    if (connectedInfo && state === 'default') {
      setInfo(connectedInfo);
      setState('connected');
    }
  }, [connectedInfo, state]);

  const handleConnect = async () => {
    if (!token.trim()) return;
    setState('validating');
    try {
      const result = await onConnect(token.trim());
      if (result.success) {
        setState('connected');
        setInfo({
          username: result.username ?? '',
          maskedToken: `${token.slice(0, 4)}····${token.slice(-4)}`,
          detail: result.detail ?? '',
        });
        onConnected?.();
      } else {
        setState('error');
        setError(result.error ?? 'Invalid or expired token');
      }
    } catch {
      setState('error');
      setError('Connection failed');
    }
  };

  const handleChange = () => {
    setState('default');
    setToken('');
    setInfo(undefined);
  };

  return (
    <div>
      <div className="flex gap-[var(--nope-space-sm)]">
        <input
          type={state === 'connected' ? 'text' : 'password'}
          value={state === 'connected' ? (info?.maskedToken ?? '') : token}
          onChange={e => {
            setToken(e.target.value);
            if (state === 'error') setState('default');
          }}
          onKeyDown={e => e.key === 'Enter' && handleConnect()}
          placeholder={placeholder}
          disabled={state === 'connected' || state === 'validating'}
          className="input flex-1"
          style={
            state === 'error'
              ? { borderColor: 'var(--nope-input-border-error)' }
              : state === 'connected'
                ? { borderColor: 'var(--nope-input-border-success)' }
                : undefined
          }
        />
        <button
          onClick={state === 'connected' ? handleChange : handleConnect}
          disabled={state === 'validating'}
          className="bg-text-primary text-bg h-8 cursor-pointer rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50">
          {state === 'validating' ? '...' : state === 'connected' ? 'Change' : state === 'error' ? 'Retry' : 'Connect'}
        </button>
      </div>
      {state === 'connected' && info && (
        <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
          <StatusDot status="green" />
          <span className="text-text-secondary text-xs">
            <strong className="text-text-primary font-medium">{info.username}</strong>
            {info.detail && ` · ${info.detail}`}
          </span>
        </div>
      )}
      {state === 'error' && (
        <div className="mt-[var(--nope-space-sm)] flex items-center gap-[var(--nope-space-sm)]">
          <StatusDot status="red" />
          <span className="text-accent-red text-xs">{error}</span>
        </div>
      )}
    </div>
  );
}
