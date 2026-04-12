// useGoogleSignIn.ts
import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'auth.cachedEmail';

const getAuthToken = (interactive: boolean): Promise<string> =>
  new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, token => {
      if (chrome.runtime.lastError || !token) {
        reject(new Error(chrome.runtime.lastError?.message ?? 'No token returned'));
      } else {
        resolve(token as string);
      }
    });
  });

export const useGoogleSignIn = () => {
  const [state, setState] = useState<SignInState>({ status: 'idle' });

  const signIn = useCallback(async (interactive = true) => {
    setState({ status: 'signing-in' });
    try {
      const accessToken = await getAuthToken(interactive);
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error('Google userinfo failed');
      const { email } = (await res.json()) as { email: string };
      await chrome.storage.local.set({ [STORAGE_KEY]: email });
      setState({ status: 'signed-in', email, accessToken });
      return { email, accessToken };
    } catch (e) {
      setState({ status: 'error', message: String(e) });
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    const current = await new Promise<string | undefined>(resolve => {
      chrome.identity.getAuthToken({ interactive: false }, t => resolve(t as string | undefined));
    });
    if (current) {
      await new Promise<void>(resolve => chrome.identity.removeCachedAuthToken({ token: current }, () => resolve()));
      await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${current}`);
    }
    await chrome.storage.local.remove(STORAGE_KEY);
    setState({ status: 'idle' });
  }, []);

  useEffect(() => {
    signIn(false).catch(() => {
      /* not signed in yet, stay idle */
    });
  }, [signIn]);

  return { state, signIn, signOut };
};

export type SignInState =
  | { status: 'idle' }
  | { status: 'signing-in' }
  | { status: 'signed-in'; email: string; accessToken: string }
  | { status: 'error'; message: string };
