// useGoogleSignIn.ts
// Routes sign-in/out through the background worker, which runs
// chrome.identity.launchWebAuthFlow against the Web-application OAuth client.
// The legacy chrome.identity.getAuthToken path is unsupported by Google.

import { GOOGLE_STORAGE_EMAIL } from '@extension/shared';
import { useCallback, useEffect, useState } from 'react';

interface GoogleSignInResult {
  success: boolean;
  email?: string;
  accessToken?: string;
  error?: string;
}

const sendSignIn = (interactive: boolean): Promise<GoogleSignInResult> =>
  new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'GOOGLE_SIGN_IN', interactive }, (response: GoogleSignInResult) => {
      if (chrome.runtime.lastError || !response) {
        resolve({ success: false, error: chrome.runtime.lastError?.message ?? 'no_response' });
      } else {
        resolve(response);
      }
    });
  });

const sendSignOut = (): Promise<void> =>
  new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'GOOGLE_SIGN_OUT' }, () => resolve());
  });

export const useGoogleSignIn = () => {
  const [state, setState] = useState<SignInState>({ status: 'idle' });

  const signIn = useCallback(async (interactive = true) => {
    setState({ status: 'signing-in' });
    const res = await sendSignIn(interactive);
    if (res.success && res.email && res.accessToken) {
      setState({ status: 'signed-in', email: res.email, accessToken: res.accessToken });
      return { email: res.email, accessToken: res.accessToken };
    }
    // Silent sign-in failures stay idle; interactive failures surface the error.
    if (interactive) setState({ status: 'error', message: res.error ?? 'sign_in_failed' });
    else setState({ status: 'idle' });
    throw new Error(res.error ?? 'sign_in_failed');
  }, []);

  const signOut = useCallback(async () => {
    await sendSignOut();
    await chrome.storage.local.remove(GOOGLE_STORAGE_EMAIL);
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
