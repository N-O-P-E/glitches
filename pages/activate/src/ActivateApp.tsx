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
  const [message, setMessage] = useState('Activating…');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const email = params.get('email')?.trim().toLowerCase();
    const key = params.get('key')?.trim().toUpperCase();
    if (!email || !key) {
      setStatus('error');
      setMessage('Missing email or key in URL.');
      return;
    }

    (async () => {
      const deviceId = await getOrCreateDeviceId();
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, key, deviceId }),
        });
        const json = await res.json();
        if (!res.ok) {
          setStatus('error');
          setMessage(json.error ?? 'Activation failed.');
          return;
        }
        await chrome.storage.local.set({
          'auth.email': email,
          'auth.key': key,
          'auth.deviceId': deviceId,
          'auth.jwt': json.token,
          'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
        });
        setStatus('success');
        setMessage('Activated! Redirecting…');

        const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
        const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;
        const target = needsWorkspaceSetup
          ? 'workspace-setup/index.html'
          : onboardingCompleted
            ? null
            : 'onboarding/index.html';
        if (target) {
          await chrome.tabs.create({ url: chrome.runtime.getURL(target) });
        }
        const currentTab = await chrome.tabs.getCurrent();
        if (currentTab?.id) await chrome.tabs.remove(currentTab.id);
      } catch (e) {
        setStatus('error');
        setMessage(`Network error: ${String(e)}`);
      }
    })();
  }, []);

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: '-apple-system, system-ui, sans-serif',
        background: '#0a0a0a',
        color: '#fafafa',
        padding: 48,
      }}>
      <div style={{ textAlign: 'center' }}>
        <h1>{status === 'error' ? 'Activation failed' : 'Activating Glitches…'}</h1>
        <p style={{ color: '#a3a3a3' }}>{message}</p>
      </div>
    </main>
  );
};

export default ActivateApp;
