// backend/supabase/functions/admin-create-key/index.ts
//
// Super-admin-only endpoint to mint N free-floating promo license keys.
// Unlike admin-grant-lifetime, these keys are NOT pre-bound to an email and
// no activation email is sent — they're claimed first-come-first-served
// by whichever Google-authenticated email calls redeem-key first.
//
// Per-key duration (`durationDays`) becomes `access_expires_at` only at
// claim time (computed by redeem-key as `now() + durationDays * day`), so a
// "30-day promo" gives the claimer 30 days starting whenever they redeem.
// `claimBy` is the issuance-side deadline: the key can't be redeemed at
// all after that timestamp. Either or both may be omitted.
//
// Input:  { googleAccessToken, count, type?, durationDays?, claimBy?, note? }
// Output: { ok: true, keys: string[] }

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireSuperAdmin } from '../_shared/admin.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';

const MAX_KEYS_PER_REQUEST = 100;
const VALID_TYPES = new Set(['promo', 'lifetime']);

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: {
    googleAccessToken?: string;
    count?: number;
    type?: string;
    durationDays?: number | null;
    claimBy?: string | null;
    note?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  let admin;
  try {
    admin = await requireSuperAdmin(body.googleAccessToken);
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    return json({ error: reason }, reason === 'forbidden' ? 403 : 401);
  }

  const count = Math.floor(Number(body.count ?? 1));
  if (!Number.isFinite(count) || count < 1 || count > MAX_KEYS_PER_REQUEST) {
    return json({ error: 'invalid_count', max: MAX_KEYS_PER_REQUEST }, 400);
  }

  const type = body.type ?? 'promo';
  if (!VALID_TYPES.has(type)) return json({ error: 'invalid_type' }, 400);

  let durationDays: number | null = null;
  if (body.durationDays != null) {
    const n = Math.floor(Number(body.durationDays));
    if (!Number.isFinite(n) || n < 1) return json({ error: 'invalid_duration_days' }, 400);
    durationDays = n;
  }

  let claimBy: string | null = null;
  if (body.claimBy != null && body.claimBy !== '') {
    const d = new Date(body.claimBy);
    if (Number.isNaN(d.getTime())) return json({ error: 'invalid_claim_by' }, 400);
    if (d.getTime() <= Date.now()) return json({ error: 'claim_by_in_past' }, 400);
    claimBy = d.toISOString();
  }

  const supa = serviceClient();
  const rows = Array.from({ length: count }, () => ({
    key: generateLicenseKey(),
    type,
    duration_days: durationDays,
    claim_by: claimBy,
    note: body.note ?? null,
    issued_by: admin.email,
  }));

  const { data, error } = await supa.from('license_keys').insert(rows).select('key');
  if (error) {
    console.error('admin_create_key_failed', error);
    return json({ error: 'db_error', message: error.message }, 500);
  }

  return json({ ok: true, keys: (data ?? []).map(r => r.key) });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
