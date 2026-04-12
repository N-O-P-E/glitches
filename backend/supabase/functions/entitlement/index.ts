// entitlement/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { signEntitlement, type EntitlementClaims } from '../_shared/jwt.ts';
import { serviceClient } from '../_shared/supabase.ts';

const TOKEN_TTL_SECONDS = 24 * 60 * 60;

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { googleAccessToken?: string; deviceId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.googleAccessToken || !body.deviceId) return json({ error: 'missing_fields' }, 400);

  let identity;
  try {
    identity = await verifyGoogleAccessToken(body.googleAccessToken);
  } catch (e) {
    return json({ error: 'google_auth_failed', message: String(e) }, 401);
  }

  const supa = serviceClient();
  await supa.from('accounts').upsert({ email: identity.email, last_seen_at: new Date().toISOString() });

  const claims: EntitlementClaims = {
    email: identity.email,
    status: 'none', // Task 16 replaces this with subscription-aware status
    plan: null,
    deviceId: body.deviceId,
  };

  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) return json({ error: 'server_misconfig' }, 500);
  const token = await signEntitlement(claims, secret, TOKEN_TTL_SECONDS);

  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
