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

      // Fresh-account heuristic: a different activating email on the same
      // Chrome profile means this is effectively a new user — reset
      // onboardingCompleted so the tour plays again. Identical to the logic
      // in pages/activate so reactivating here matches reactivating via
      // magic-link.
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
      <div className="flex flex-col items-center gap-[var(--nope-space-md)] text-center">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full text-xl"
          style={{
            background: 'var(--nope-accent-green-10)',
            color: 'var(--nope-accent-green)',
            border: '1px solid var(--nope-accent-green)',
          }}>
          ✓
        </div>
        <h2 className="text-text-primary text-lg font-semibold">You&apos;re activated</h2>
        <p className="text-text-secondary text-sm leading-relaxed">
          Click the Glitches icon in your Chrome toolbar to open the side panel and start reporting issues.
        </p>
        <button onClick={() => window.close()} className="btn btn-secondary">
          Close tab
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--nope-space-md)]">
      <label className="block">
        <span className="text-text-secondary mb-1 block text-sm font-medium">Email</span>
        <input
          type="email"
          placeholder="you@company.com"
          value={email}
          onChange={e => setEmail(e.target.value)}
          className="input w-full"
          autoComplete="email"
        />
      </label>
      <label className="block">
        <span className="text-text-secondary mb-1 block text-sm font-medium">License key</span>
        <input
          type="text"
          placeholder="GL-XXXX-XXXX-XXXX-XXXX"
          value={key}
          onChange={e => setKey(e.target.value)}
          className="input w-full"
          style={{ fontFamily: 'var(--nope-font-mono)' }}
        />
      </label>
      <button onClick={submit} disabled={!email || !key || submitting} className="btn btn-primary btn-full">
        {submitting ? 'Activating…' : 'Activate'}
      </button>
      <button onClick={onBack} className="btn btn-ghost text-text-tertiary text-sm">
        ← Back
      </button>
      {error && <p className="text-accent-red text-sm">{error}</p>}
    </div>
  );
};

export default ActivationForm;
