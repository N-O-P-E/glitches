// Integration tests for activate. Requires the function to be deployed to the linked project.
// Run: SUPABASE_URL=https://hbieoplhrwygajqripla.supabase.co deno test backend/supabase/functions/activate/index.test.ts --allow-env --allow-net
// Each test cleans up its own data in try/finally.
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';

Deno.test({
  name: 'activate: solo key + matching email + new device → 200 with token',
  permissions: { env: true, net: true },
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const supa = serviceClient();
    const email = `test-activate-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    const deviceId = crypto.randomUUID();

    await supa.from('accounts').insert({ email });
    await supa.from('license_keys').insert({ key, type: 'solo', owner_email: email });
    await supa.from('accounts').update({ license_key: key }).eq('email', email);

    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, key, deviceId }),
      });
      assertEquals(res.status, 200);
      const json = await res.json();
      assertEquals(typeof json.token, 'string');
      assertEquals(json.claims.email, email);
      assertEquals(json.claims.deviceId, deviceId);

      const { data: devices } = await supa.from('devices').select('id').eq('account_email', email);
      assertEquals(devices?.length, 1);
    } finally {
      await supa.from('devices').delete().eq('account_email', email);
      await supa.from('accounts').update({ license_key: null }).eq('email', email);
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('accounts').delete().eq('email', email);
      await supa.from('activation_events').delete().eq('email', email);
    }
  },
});

Deno.test({
  name: 'activate: wrong email for solo key → 403 email_not_authorized',
  permissions: { env: true, net: true },
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const supa = serviceClient();
    const email = `owner-${crypto.randomUUID()}@example.test`;
    const wrongEmail = `wrong-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    await supa.from('accounts').insert({ email });
    await supa.from('license_keys').insert({ key, type: 'solo', owner_email: email });
    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: wrongEmail, key, deviceId: crypto.randomUUID() }),
      });
      assertEquals(res.status, 403);
      assertEquals((await res.json()).error, 'email_not_authorized');
    } finally {
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('accounts').delete().eq('email', email);
      await supa.from('activation_events').delete().in('email', [email, wrongEmail]);
    }
  },
});

Deno.test({
  name: 'activate: invalid key → 401 invalid_key',
  permissions: { env: true, net: true },
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const bogusKey = 'GL-XXXX-XXXX-XXXX-ZZZZ';
    const email = `noexist-${crypto.randomUUID()}@example.test`;
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, key: bogusKey, deviceId: crypto.randomUUID() }),
    });
    assertEquals(res.status, 401);
    assertEquals((await res.json()).error, 'invalid_key');
    const supa = serviceClient();
    await supa.from('activation_events').delete().eq('email', email);
  },
});

Deno.test({
  name: 'activate: workspace key + allowlisted email → 200 with workspace claims + activated_at set',
  permissions: { env: true, net: true },
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const supa = serviceClient();
    const adminEmail = `admin-${crypto.randomUUID()}@example.test`;
    const memberEmail = `member-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    const deviceId = crypto.randomUUID();

    await supa.from('accounts').insert([{ email: adminEmail }, { email: memberEmail }]);
    const { data: ws } = await supa
      .from('workspaces')
      .insert({ name: 'Test WS', owner_email: adminEmail, plan_tier: 'team', plan_status: 'trialing', seat_limit: 10 })
      .select('id')
      .single();
    await supa
      .from('license_keys')
      .insert({ key, type: 'workspace', workspace_id: ws!.id, owner_email: adminEmail, seat_limit: 10 });
    await supa.from('workspace_members').insert({ workspace_id: ws!.id, email: memberEmail, role: 'employee' });

    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: memberEmail, key, deviceId }),
      });
      assertEquals(res.status, 200);
      const json = await res.json();
      assertEquals(json.claims.workspace_id, ws!.id);
      assertEquals(json.claims.workspace_role, 'employee');

      const { data: m } = await supa
        .from('workspace_members')
        .select('activated_at')
        .eq('workspace_id', ws!.id)
        .eq('email', memberEmail)
        .single();
      assertEquals(typeof m?.activated_at, 'string');
    } finally {
      await supa.from('devices').delete().eq('account_email', memberEmail);
      await supa.from('workspace_members').delete().eq('workspace_id', ws!.id);
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('workspaces').delete().eq('id', ws!.id);
      await supa.from('accounts').delete().in('email', [adminEmail, memberEmail]);
      await supa.from('activation_events').delete().in('email', [adminEmail, memberEmail]);
    }
  },
});
