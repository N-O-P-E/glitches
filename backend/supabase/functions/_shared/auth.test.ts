// backend/supabase/functions/_shared/auth.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { signEntitlement } from './jwt.ts';
import { requireJwtCaller } from './auth.ts';

const SECRET = 'test-secret-long-enough-for-hs256-signing-abcdefgh';

const emptyWs = {
  workspace_id: null,
  workspace_role: null,
  workspace_plan_status: null,
  workspace_cloud_id: null,
  workspace_site_name: null,
  workspace_site_url: null,
  assigned_jira_project_key: null,
  assigned_jira_project_name: null,
  is_workspace_owner: false,
} as const;

Deno.test('requireJwtCaller parses Bearer token + returns claims', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const token = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'solo', deviceId: 'd1', ...emptyWs },
    SECRET,
    60,
  );
  const req = new Request('https://x', { headers: { authorization: `Bearer ${token}` } });
  const claims = await requireJwtCaller(req);
  assertEquals(claims.email, 'a@b.com');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects missing header', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  await assertRejects(() => requireJwtCaller(new Request('https://x')), Error, 'missing_authorization');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects bad scheme', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const req = new Request('https://x', { headers: { authorization: 'Basic abc' } });
  await assertRejects(() => requireJwtCaller(req), Error, 'missing_authorization');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects bad signature', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const req = new Request('https://x', { headers: { authorization: 'Bearer bad.jwt.here' } });
  await assertRejects(() => requireJwtCaller(req), Error, 'invalid_jwt');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});
