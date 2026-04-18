// jira-oauth-exchange/index.ts
// Proxies Atlassian OAuth 2.0 (3LO) token calls so the client_secret
// never leaves the server. Atlassian requires client_secret on every
// token request — even with PKCE — so the Chrome extension delegates
// both the initial code exchange and refresh calls to this function.
//
// Env:
//   JIRA_OAUTH_CLIENT_ID      - must match CEB_JIRA_OAUTH_CLIENT_ID in the extension
//   JIRA_OAUTH_CLIENT_SECRET  - Atlassian-issued secret; never ships to the client
//
// Input (authorization_code): { grant_type: 'authorization_code', code, redirect_uri, code_verifier }
// Input (refresh_token):      { grant_type: 'refresh_token', refresh_token }
// Output: forwards Atlassian's token response verbatim (with its status code).

import { corsHeaders, preflight } from '../_shared/cors.ts';

const TOKEN_URL = 'https://auth.atlassian.com/oauth/token';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const clientId = Deno.env.get('JIRA_OAUTH_CLIENT_ID');
  const clientSecret = Deno.env.get('JIRA_OAUTH_CLIENT_SECRET');
  if (!clientId || !clientSecret) {
    return json({ error: 'server_misconfigured', message: 'Jira OAuth credentials not set' }, 500);
  }

  const body = (await req.json().catch(() => null)) as {
    grant_type?: 'authorization_code' | 'refresh_token';
    code?: string;
    redirect_uri?: string;
    code_verifier?: string;
    refresh_token?: string;
  } | null;
  if (!body?.grant_type) return json({ error: 'missing_fields', message: 'grant_type required' }, 400);

  let atlassianBody: Record<string, string>;
  if (body.grant_type === 'authorization_code') {
    if (!body.code || !body.redirect_uri || !body.code_verifier) {
      return json({ error: 'missing_fields', message: 'code, redirect_uri, code_verifier required' }, 400);
    }
    atlassianBody = {
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code: body.code,
      redirect_uri: body.redirect_uri,
      code_verifier: body.code_verifier,
    };
  } else if (body.grant_type === 'refresh_token') {
    if (!body.refresh_token) {
      return json({ error: 'missing_fields', message: 'refresh_token required' }, 400);
    }
    atlassianBody = {
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: body.refresh_token,
    };
  } else {
    return json({ error: 'invalid_grant_type' }, 400);
  }

  const atlassianRes = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(atlassianBody),
  });

  // Forward Atlassian's response verbatim with its status so the client can
  // react to specific error codes (invalid_grant → force re-auth, etc.).
  const text = await atlassianRes.text();
  return new Response(text, {
    status: atlassianRes.status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
