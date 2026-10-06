import DotGridBackground from './components/DotGridBackground';
import { Footer } from './components/Footer';
import { initTheme } from './lib/applyTheme';
import { localActivation, restoreConnectorsForAccount } from '@extension/shared';
import { useEffect, useState } from 'react';

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

const getOrCreateDeviceId = async (): Promise<string> => {
  const { 'auth.deviceId': existing } = await chrome.storage.local.get('auth.deviceId');
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  await chrome.storage.local.set({ 'auth.deviceId': fresh });
  return fresh;
};

const ActivateApp = () => {
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [message, setMessage] = useState('Exchanging your magic link for an entitlement…');

  useEffect(() => initTheme(), []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const email = params.get('email')?.trim().toLowerCase();
    const key = params.get('key')?.trim().toUpperCase();
    if (!email || !key) {
      setStatus('error');
      setMessage('Missing email or key in the URL. Use the activation link from your email.');
      return;
    }

    (async () => {
      const deviceId = await getOrCreateDeviceId();
      try {
        const local = localActivation(email, key, deviceId);
        const res = local
          ? undefined
          : await fetch(ENDPOINT, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ email, key, deviceId }),
            });
        const json = local ?? (await res?.json());
        if (res && !res.ok) {
          setStatus('error');
          setMessage(json.error ?? 'Activation failed.');
          return;
        }

        // Account-bound onboarding: check the per-device history of
        // emails that finished onboarding. Matches the same logic in
        // pages/welcome/ActivationForm so magic-link and manual-key
        // activations behave identically.
        const { onboardingCompletedEmails } = (await chrome.storage.local.get('onboardingCompletedEmails')) as {
          onboardingCompletedEmails?: string[];
        };
        const alreadyOnboarded = Array.isArray(onboardingCompletedEmails) && onboardingCompletedEmails.includes(email);
        if (alreadyOnboarded) {
          await chrome.storage.local.set({ onboardingCompleted: true });
        } else {
          await chrome.storage.local.remove('onboardingCompleted');
        }

        await chrome.storage.local.set({
          'auth.email': email,
          'auth.key': key,
          'auth.deviceId': deviceId,
          'auth.jwt': json.token,
          'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
        });

        // Replay this account's previously-connected trackers (or clear
        // the working keys if this is a first-time sign-in) so connector
        // tokens stay scoped per email on this device.
        await restoreConnectorsForAccount(email);
        setStatus('success');
        setMessage('Activated — redirecting…');

        const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;
        if (needsWorkspaceSetup) {
          window.location.replace(chrome.runtime.getURL('workspace-setup/index.html'));
        } else if (!alreadyOnboarded) {
          window.location.replace(chrome.runtime.getURL('onboarding/index.html'));
        } else {
          // Returning user from a magic link: open the side panel on the
          // previous tab and close this one. Magic-link activation runs
          // from a useEffect on mount — there's no user gesture to
          // preserve, so sidePanel.open may fail in strict Chrome
          // builds. Fall back to the static message if that happens.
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
            // fall through
          }
          setMessage('You’re activated. Click the Glitches icon in your toolbar to open the side panel.');
        }
      } catch (e) {
        setStatus('error');
        setMessage(`Network error: ${String(e)}`);
      }
    })();
  }, []);

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <main className="relative z-[1] flex min-h-screen items-center justify-center px-6 pb-24 pt-16">
        <div className="fade-slide-in flex w-full max-w-md flex-col items-center text-center">
          <div className="relative mb-[var(--nope-space-lg)]">
            <img
              src="./icon-128.png"
              alt="Glitches"
              width={56}
              height={56}
              className="rounded-[var(--nope-radius-lg)]"
            />
            {status === 'pending' && (
              <div
                className="absolute -inset-2 animate-spin rounded-full border-2 border-transparent"
                style={{ borderTopColor: 'var(--nope-accent)' }}
              />
            )}
            {status === 'success' && (
              <span
                className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full"
                style={{ background: 'var(--nope-accent-green)' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M5.75 12.75L9.25 16.25L18.25 7.75"
                    stroke="#fff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            )}
            {status === 'error' && (
              <span
                className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full"
                style={{ background: 'var(--nope-accent-red)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
                    stroke="#fff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            )}
          </div>

          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">
            {status === 'error' ? 'Activation failed' : status === 'success' ? 'Activated' : 'Activating Glitches…'}
          </h1>
          <p className="text-text-secondary mt-[var(--nope-space-sm)] max-w-sm text-sm leading-relaxed">{message}</p>

          {status === 'error' && (
            <a
              href={chrome.runtime.getURL('welcome/index.html')}
              className="btn btn-secondary mt-[var(--nope-space-lg)]">
              Back to welcome
            </a>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ActivateApp;
