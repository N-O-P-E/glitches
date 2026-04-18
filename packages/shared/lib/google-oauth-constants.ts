// Google OAuth 2.0 (implicit flow) via chrome.identity.launchWebAuthFlow.
//
// Why not chrome.identity.getAuthToken: Google now rejects that flow with
// "Custom URI scheme is not supported on Chrome apps" (400 invalid_request).
// The modern path is launchWebAuthFlow → Web-application OAuth client →
// https://<extension-id>.chromiumapp.org/ redirect.

export const GOOGLE_OAUTH_CLIENT_ID = '118446364649-tvj356p11q8p59tmqo55utjqcna21vae.apps.googleusercontent.com';

export const GOOGLE_OAUTH_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_REVOKE_URL = 'https://accounts.google.com/o/oauth2/revoke';
export const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

export const GOOGLE_OAUTH_SCOPES = ['openid', 'email', 'profile'] as const;
export const GOOGLE_OAUTH_SCOPE_STRING = GOOGLE_OAUTH_SCOPES.join(' ');

// Refresh/re-auth this many ms before `expiresAt` to avoid a race.
export const GOOGLE_OAUTH_REFRESH_SKEW_MS = 60_000;

// Storage keys (written by background, read by any context).
export const GOOGLE_STORAGE_ACCESS_TOKEN = 'googleOauthAccessToken';
export const GOOGLE_STORAGE_EXPIRES_AT = 'googleOauthExpiresAt';
export const GOOGLE_STORAGE_EMAIL = 'auth.cachedEmail';
