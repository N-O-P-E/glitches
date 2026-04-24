import { restoreConnectorsForAccount } from '@extension/shared';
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

      // Account-bound onboarding: `onboardingCompletedEmails` is a
      // per-device history of which accounts finished the tour. If this
      // email is in the history, treat onboarding as done and set the
      // active-session flag; otherwise clear it so the tour plays.
      const newEmail = email.trim().toLowerCase();
      const { onboardingCompletedEmails } = (await chrome.storage.local.get('onboardingCompletedEmails')) as {
        onboardingCompletedEmails?: string[];
      };
      const alreadyOnboarded = Array.isArray(onboardingCompletedEmails) && onboardingCompletedEmails.includes(newEmail);
      if (alreadyOnboarded) {
        await chrome.storage.local.set({ onboardingCompleted: true });
      } else {
        await chrome.storage.local.remove('onboardingCompleted');
      }

      await chrome.storage.local.set({
        'auth.email': newEmail,
        'auth.key': key.trim().toUpperCase(),
        'auth.deviceId': deviceId,
        'auth.jwt': json.token,
        'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
      });

      // Restore this account's previously-connected trackers into the
      // working keys. If this is the first time `newEmail` signs in on
      // this device the helper clears the working keys, so the user
      // sees no connections instead of inheriting the previous user's.
      await restoreConnectorsForAccount(newEmail);

      const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;

      if (needsWorkspaceSetup) {
        window.location.replace(chrome.runtime.getURL('workspace-setup/index.html'));
      } else if (!alreadyOnboarded) {
        window.location.replace(chrome.runtime.getURL('onboarding/index.html'));
      } else {
        // Returning user: skip the "You're activated — click the toolbar"
        // holding screen and open the side panel directly on the previous
        // tab. The user gesture from submit() is still valid here, so
        // chrome.sidePanel.open works inline (same trick as
        // OnboardingApp.finish).
        try {
          const [currentTab, tabs] = await Promise.all([
            chrome.tabs.getCurrent(),
            chrome.tabs.query({ currentWindow: true }),
          ]);
          const thisTabId = currentTab?.id;
          const candidate =
            tabs.find(t => t.id !== thisTabId && t.url && /^https?:\/\//.test(t.url)) ??
            tabs.find(t => t.id !== thisTabId);
          if (candidate?.id !== undefined) {
            await chrome.sidePanel.setOptions({
              tabId: candidate.id,
              enabled: true,
              path: 'side-panel/index.html',
            });
            await chrome.tabs.update(candidate.id, { active: true });
            await chrome.sidePanel.open({ tabId: candidate.id });
            window.close();
            return;
          }
        } catch {
          // fall through to the success screen below as a fallback
        }
        setSucceeded(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Welcome palette — matches glitches-website. Duplicated here so this form
  // stays internally consistent without depending on the CSS-var theme system.
  const BODY_FONT = "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  const TEXT_PRIMARY = '#f1f5f9';
  const TEXT_SECONDARY = 'rgba(241, 245, 249, 0.45)';
  const BORDER = 'rgba(148, 163, 184, 0.15)';
  const INPUT_BG = 'rgba(15, 23, 42, 0.6)';
  const PURPLE_500 = '#8b5cf6';
  const PURPLE_600 = '#7c3aed';

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: INPUT_BG,
    border: `1px solid ${BORDER}`,
    borderRadius: 10,
    padding: '10px 14px',
    color: TEXT_PRIMARY,
    fontFamily: BODY_FONT,
    fontSize: 14,
    outline: 'none',
  };

  if (succeeded) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" style={{ fontFamily: BODY_FONT }}>
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full text-xl"
          style={{
            background: 'rgba(74, 222, 128, 0.12)',
            color: '#4ade80',
            border: '1px solid #4ade80',
          }}>
          ✓
        </div>
        <h2 style={{ color: TEXT_PRIMARY, fontSize: 18, fontWeight: 600, margin: 0 }}>You&apos;re activated</h2>
        <p style={{ color: TEXT_SECONDARY, fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          Click the Glitches icon in your Chrome toolbar to open the side panel and start reporting issues.
        </p>
        <button
          onClick={() => window.close()}
          type="button"
          style={{
            background: 'transparent',
            border: `1px solid ${BORDER}`,
            color: TEXT_PRIMARY,
            borderRadius: 999,
            padding: '10px 20px',
            fontFamily: BODY_FONT,
            fontSize: 14,
            cursor: 'pointer',
          }}>
          Close tab
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" style={{ fontFamily: BODY_FONT }}>
      <label className="block">
        <span style={{ color: TEXT_SECONDARY, fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 6 }}>
          Email
        </span>
        <input
          type="email"
          placeholder="you@company.com"
          value={email}
          onChange={e => setEmail(e.target.value)}
          autoComplete="email"
          style={inputStyle}
        />
      </label>
      <label className="block">
        <span style={{ color: TEXT_SECONDARY, fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 6 }}>
          License key
        </span>
        <input
          type="text"
          placeholder="GL-XXXX-XXXX-XXXX-XXXX"
          value={key}
          onChange={e => setKey(e.target.value)}
          style={{ ...inputStyle, fontFamily: MONO }}
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          type="button"
          style={{
            background: 'transparent',
            border: `1px solid ${BORDER}`,
            color: TEXT_PRIMARY,
            fontFamily: BODY_FONT,
            fontSize: 14,
            fontWeight: 500,
            borderRadius: 999,
            padding: '12px 20px',
            cursor: 'pointer',
            flexShrink: 0,
          }}>
          Back
        </button>
        <button
          onClick={submit}
          disabled={!email || !key || submitting}
          type="button"
          style={{
            flex: 1,
            background: `linear-gradient(90deg, ${PURPLE_600}, ${PURPLE_500})`,
            color: '#ffffff',
            border: 'none',
            borderRadius: 999,
            padding: '12px 20px',
            fontFamily: BODY_FONT,
            fontSize: 14,
            fontWeight: 500,
            cursor: !email || !key || submitting ? 'not-allowed' : 'pointer',
            opacity: !email || !key || submitting ? 0.55 : 1,
            boxShadow: '0 10px 24px -8px rgba(139, 92, 246, 0.3)',
          }}>
          {submitting ? 'Activating…' : 'Activate / login'}
        </button>
      </div>
      {error && <p style={{ color: '#f87171', fontSize: 13, margin: 0 }}>{error}</p>}
    </div>
  );
};

export default ActivationForm;
