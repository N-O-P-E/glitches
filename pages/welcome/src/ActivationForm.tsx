import { useState } from 'react';

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

const getOrCreateDeviceId = async (): Promise<string> => {
  const { 'auth.deviceId': existing } = await chrome.storage.local.get('auth.deviceId');
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  await chrome.storage.local.set({ 'auth.deviceId': fresh });
  return fresh;
};

const friendlyError = (code: string): string => {
  switch (code) {
    case 'invalid_key':
      return "That key doesn't exist. Double-check the email in your activation email.";
    case 'email_not_authorized':
      return "That email isn't authorized for this license key.";
    case 'key_revoked':
      return 'This license key has been revoked. Contact support.';
    case 'device_limit_exceeded':
      return 'You have reached the 3-device limit. Sign out of a device from another browser first.';
    default:
      return `Activation failed: ${code}`;
  }
};

const ActivationForm = ({ onBack }: { onBack: () => void }) => {
  const [email, setEmail] = useState('');
  const [key, setKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const deviceId = await getOrCreateDeviceId();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), key: key.trim(), deviceId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(friendlyError(json.error ?? 'unknown_error'));
        return;
      }

      // If this device is activating under a different email than last time,
      // treat it as a fresh user on this profile: clear the `onboardingCompleted`
      // flag so the tour shows again. Without this, a user who wipes + rebuilds
      // their account (or switches accounts) keeps the stale "already onboarded"
      // flag and lands on the returning-user screen.
      const newEmail = email.trim().toLowerCase();
      const { 'auth.email': previousEmail } = await chrome.storage.local.get('auth.email');
      if (!previousEmail || previousEmail.toLowerCase() !== newEmail) {
        await chrome.storage.local.remove('onboardingCompleted');
      }

      await chrome.storage.local.set({
        'auth.email': newEmail,
        'auth.key': key.trim().toUpperCase(),
        'auth.deviceId': deviceId,
        'auth.jwt': json.token,
        'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
      });

      const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
      const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;

      // Navigate the current tab forward. Don't spawn new tabs — keeps the
      // flow single-threaded and avoids the previous bug where closing the
      // welcome tab left the user focused on whatever was behind it.
      if (needsWorkspaceSetup) {
        window.location.replace(chrome.runtime.getURL('workspace-setup/index.html'));
      } else if (!onboardingCompleted) {
        window.location.replace(chrome.runtime.getURL('onboarding/index.html'));
      } else {
        setSucceeded(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (succeeded) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          alignItems: 'center',
          maxWidth: 360,
          margin: '0 auto',
          textAlign: 'center',
        }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            background: 'rgba(34, 197, 94, 0.12)',
            border: '1px solid rgba(34, 197, 94, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 28,
            color: '#22c55e',
          }}>
          ✓
        </div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: '#fafafa' }}>You&apos;re activated</h2>
        <p style={{ margin: 0, color: '#a3a3a3', fontSize: 14, lineHeight: 1.55 }}>
          Click the Glitches icon in your Chrome toolbar to open the side panel and start reporting issues. You can
          close this tab.
        </p>
        <button onClick={() => window.close()} style={{ ...buttonStyle, marginTop: 8 }}>
          Close tab
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        alignItems: 'stretch',
        maxWidth: 360,
        margin: '0 auto',
      }}>
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        style={inputStyle}
      />
      <input
        type="text"
        placeholder="GL-XXXX-XXXX-XXXX-XXXX"
        value={key}
        onChange={e => setKey(e.target.value)}
        style={{ ...inputStyle, fontFamily: 'ui-monospace, monospace' }}
      />
      <button onClick={submit} disabled={!email || !key || submitting} style={buttonStyle}>
        {submitting ? 'Activating…' : 'Activate'}
      </button>
      <button onClick={onBack} style={linkButtonStyle}>
        ← Back
      </button>
      {error && <p style={{ color: '#ef4444', margin: '8px 0 0', fontSize: 14 }}>{error}</p>}
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: '1px solid #404040',
  background: '#171717',
  color: '#fafafa',
  fontSize: 16,
};

const buttonStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: 'none',
  background: '#fafafa',
  color: '#0a0a0a',
  fontSize: 16,
  fontWeight: 600,
  cursor: 'pointer',
};

const linkButtonStyle: React.CSSProperties = {
  background: 'transparent',
  color: '#a3a3a3',
  border: 'none',
  fontSize: 14,
  cursor: 'pointer',
  padding: 8,
};

export default ActivationForm;
