import { snapshotConnectorsForAccount, clearWorkingConnectors } from '@extension/shared';
import { SettingsCard, StatusDot } from '@extension/ui';
import { forwardRef, useEffect, useState, useCallback } from 'react';

const BASE = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';
const DEVICE_ID_KEY = 'auth.deviceId';
// The auth-switch migration consolidated the stored email under `auth.email`.
// This card originally read a legacy `auth.cachedEmail` key that nothing
// writes anymore, so it rendered blank (hiding the sign-out button) for
// every post-switch user.
const EMAIL_KEY = 'auth.email';
const KEY_KEY = 'auth.key';
const JWT_KEY = 'auth.jwt';

type Device = { id: string; label: string | null; last_seen_at: string };

const getOrCreateDeviceId = async (): Promise<string> => {
  const stored = await chrome.storage.local.get(DEVICE_ID_KEY);
  if (stored[DEVICE_ID_KEY]) return stored[DEVICE_ID_KEY] as string;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ [DEVICE_ID_KEY]: id });
  return id;
};

const getEntitlementJwt = async (): Promise<string | null> => {
  const result = await chrome.storage.local.get(JWT_KEY);
  const jwt = result[JWT_KEY];
  return typeof jwt === 'string' && jwt.length > 0 ? jwt : null;
};

const AccountCard = forwardRef<HTMLElement>((_, ref) => {
  const [email, setEmail] = useState<string | null>(null);
  const [jwt, setJwt] = useState<string | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentId, setCurrentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('');

  // Load email + entitlement JWT from storage
  useEffect(() => {
    chrome.storage.local.get([EMAIL_KEY, 'firstName'], result => {
      const cached = result[EMAIL_KEY] as string | undefined;
      if (cached) setEmail(cached);
      setFirstName((result.firstName as string | undefined) ?? '');
    });
    getEntitlementJwt()
      .then(value => setJwt(value))
      .catch(() => {
        /* not activated */
      });
    getOrCreateDeviceId().then(setCurrentId);
  }, []);

  // Persist first name on every keystroke — greeting picks up the change via its
  // own storage listener, so no extra save button needed.
  const handleFirstNameChange = (value: string) => {
    setFirstName(value);
    const trimmed = value.trim();
    if (trimmed) chrome.storage.local.set({ firstName: trimmed });
    else chrome.storage.local.remove('firstName');
  };

  const refresh = useCallback(async (token: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${BASE}/list-devices`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = (await res.json()) as { devices: Device[] };
        setDevices(data.devices ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (jwt) void refresh(jwt);
    else setLoading(false);
  }, [jwt, refresh]);

  const handleRemove = async (deviceId: string) => {
    if (!jwt) return;
    setRemoving(deviceId);
    try {
      await fetch(`${BASE}/remove-device`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({ deviceId }),
      });
      await refresh(jwt);
    } finally {
      setRemoving(null);
    }
  };

  const handleSignOut = async () => {
    // Snapshot the currently-connected trackers under this account's slot
    // BEFORE we wipe the working keys. On next sign-in with the same email
    // `restoreConnectorsForAccount` replays the blob back into the working
    // keys, so GitHub / Jira / Productive / Auto-fix reconnect without the
    // user re-entering tokens. A different email signing in gets their
    // own slot (or a clean slate), so connector credentials never leak
    // across accounts.
    await snapshotConnectorsForAccount(email ?? undefined);
    await clearWorkingConnectors();
    // Clear the full auth set — email, licence key, JWT, cached entitlement,
    // and onboarding flag. Leaving any of these behind causes the welcome
    // page to skip straight back into the signed-in flow or breaks the
    // onboarding tour on next sign-in.
    await chrome.storage.local.remove([EMAIL_KEY, KEY_KEY, JWT_KEY, 'auth.entitlementCache', 'onboardingCompleted']);
    setEmail(null);
    setJwt(null);
    setDevices([]);
    // Tell the background to disable the side panel on every tab so any open
    // side-panel window closes instead of sitting there with a stale signed-in
    // UI. The Gate in SidePanel.tsx only re-checks entitlement on mount, so
    // we can't rely on it to notice the sign-out on its own.
    await new Promise<void>(resolve => {
      chrome.runtime.sendMessage({ type: 'SIGN_OUT' }, () => resolve());
    });
    // Match operations: once signed out, the options page has nothing to show —
    // redirect to the welcome page so the user can sign back in / resubscribe.
    window.location.replace(chrome.runtime.getURL('welcome/index.html'));
  };

  // Not signed in — render nothing (card only visible when signed in)
  if (!email) return null;

  return (
    <section ref={ref}>
      <SettingsCard
        title="Account"
        status="green"
        headerRight={
          <button
            onClick={() => void handleSignOut()}
            className="text-text-tertiary hover:text-accent-red text-micro cursor-pointer border-none bg-transparent transition-colors">
            Sign out
          </button>
        }>
        <div className="card-section space-y-[var(--nope-space-lg)]">
          {/* Email */}
          <div>
            <span className="text-text-primary mb-0.5 block text-xs font-medium">Signed in as</span>
            <span className="text-text-secondary text-xs">{email}</span>
          </div>

          {/* First name — used in the themed greeting header */}
          <div>
            <label htmlFor="first-name-input" className="text-text-primary mb-0.5 block text-xs font-medium">
              First name
            </label>
            <span className="text-text-tertiary text-xxs mb-[var(--nope-space-sm)] block leading-relaxed">
              Used in your greeting. Leave blank to fall back to your email.
            </span>
            <input
              id="first-name-input"
              type="text"
              value={firstName}
              onChange={e => handleFirstNameChange(e.target.value)}
              autoComplete="given-name"
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Devices */}
          <div>
            <span className="text-text-primary mb-0.5 block text-xs font-medium">Devices ({devices.length}/3)</span>
            <span className="text-text-tertiary text-xxs mb-[var(--nope-space-md)] block leading-relaxed">
              Your license is active on these devices. Remove a device to free up a slot.
            </span>

            {loading ? (
              <span className="text-text-tertiary text-xxs">Loading devices…</span>
            ) : devices.length === 0 ? (
              <span className="text-text-tertiary text-xxs">No devices found.</span>
            ) : (
              <div
                className="border-border overflow-hidden rounded-[var(--nope-input-radius)] border"
                style={{ background: 'var(--nope-bg-secondary)' }}>
                {devices.map((d, i) => {
                  const isCurrent = d.id === currentId;
                  return (
                    <div
                      key={d.id}
                      className={`flex items-center gap-[var(--nope-space-sm)] px-[var(--nope-space-md)] py-[var(--nope-space-sm)] ${
                        i > 0 ? 'border-border border-t' : ''
                      }`}>
                      {isCurrent ? (
                        <StatusDot status="green" size={7} className="flex-shrink-0" />
                      ) : (
                        <div
                          className="flex-shrink-0 rounded-full"
                          style={{ width: 7, height: 7, background: 'var(--nope-border)' }}
                        />
                      )}
                      <span
                        className="text-text-primary min-w-0 flex-1 truncate text-xs font-medium"
                        title={d.label ?? 'Unknown'}>
                        {d.label ?? 'Unknown'}
                      </span>
                      <span className="text-text-tertiary text-micro flex-shrink-0">
                        {new Date(d.last_seen_at).toLocaleDateString()}
                      </span>
                      {isCurrent ? (
                        <span className="text-text-tertiary text-micro flex-shrink-0 italic">this device</span>
                      ) : (
                        <button
                          onClick={() => void handleRemove(d.id)}
                          disabled={removing === d.id}
                          className="text-text-tertiary hover:text-accent-red text-micro flex-shrink-0 cursor-pointer border-none bg-transparent transition-colors disabled:opacity-50">
                          {removing === d.id ? 'Removing…' : 'Remove'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </SettingsCard>
    </section>
  );
});

AccountCard.displayName = 'AccountCard';

export { AccountCard };
