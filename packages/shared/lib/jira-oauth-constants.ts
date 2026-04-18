// Jira OAuth 2.0 (3LO) with PKCE — protocol constants.
//
// Flow reference: https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/

export const JIRA_OAUTH_AUTHORIZE_URL = 'https://auth.atlassian.com/authorize';
export const JIRA_OAUTH_TOKEN_URL = 'https://auth.atlassian.com/oauth/token';
export const JIRA_OAUTH_ACCESSIBLE_RESOURCES_URL = 'https://api.atlassian.com/oauth/token/accessible-resources';

// Atlassian OAuth 2.0 (3LO) apps are confidential clients — the token endpoint
// requires client_secret even when PKCE is used. The extension can't safely
// hold the secret, so token exchange + refresh are proxied through this
// Supabase Edge Function (`backend/supabase/functions/jira-oauth-exchange/`).
export const JIRA_OAUTH_TOKEN_EXCHANGE_PROXY_URL =
  'https://hbieoplhrwygajqripla.supabase.co/functions/v1/jira-oauth-exchange';

// Base for all Jira REST calls once we have a cloudId.
// Usage: `${JIRA_OAUTH_API_BASE}/${cloudId}/rest/api/3/...`
export const JIRA_OAUTH_API_BASE = 'https://api.atlassian.com/ex/jira';

// `audience` is fixed for Jira Cloud REST API access.
export const JIRA_OAUTH_AUDIENCE = 'api.atlassian.com';

// Classic scopes. `offline_access` is a protocol scope (not in the console);
// requesting it here is what makes Atlassian return a refresh token.
export const JIRA_OAUTH_SCOPES = [
  'read:jira-work',
  'write:jira-work',
  'read:jira-user',
  'read:me',
  'offline_access',
] as const;

export const JIRA_OAUTH_SCOPE_STRING = JIRA_OAUTH_SCOPES.join(' ');

// Refresh this many ms before `expiresAt` to avoid a race with in-flight requests.
export const JIRA_OAUTH_REFRESH_SKEW_MS = 60_000;
