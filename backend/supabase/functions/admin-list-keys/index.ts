// backend/supabase/functions/admin-list-keys/index.ts
//
// Super-admin-only endpoint that returns the most recently created license
// keys for the /admin panel's table view. Returns claim status, expiry,
// note, and issuer so the UI can show a single audit-friendly grid.
// Plain newest-first sort, capped to MAX_LIMIT to keep the payload bounded.
//
// Input:  { googleAccessToken, limit? }
// Output: { ok: true, keys: KeyRow[] }

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireSuperAdmin } from '../_shared/admin.ts';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { googleAccessToken?: string; limit?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  try {
    await requireSuperAdmin(body.googleAccessToken);
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    return json({ error: reason }, reason === 'forbidden' ? 403 : 401);
  }

  const limit = Math.min(Math.max(Math.floor(Number(body.limit ?? DEFAULT_LIMIT)), 1), MAX_LIMIT);

  const supa = serviceClient();
  const { data, error } = await supa
    .from('license_keys')
    .select(
      'key, type, created_at, redeemed_at, redeemed_email, owner_email, duration_days, claim_by, access_expires_at, revoked_at, note, issued_by',
    )
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('admin_list_keys_failed', error);
    return json({ error: 'db_error', message: error.message }, 500);
  }

  return json({ ok: true, keys: data ?? [] });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
