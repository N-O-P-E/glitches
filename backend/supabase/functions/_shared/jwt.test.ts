// jwt.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { signEntitlement, verifyEntitlement, type EntitlementClaims } from './jwt.ts';

const SECRET = 'test-secret-long-enough-for-hs256-signing-abcdefgh';

const emptyWorkspace = {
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

Deno.test('signEntitlement → verifyEntitlement round-trips B2C claims', async () => {
  const jwt = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'personal', deviceId: 'dev-1', ...emptyWorkspace },
    SECRET,
    60,
  );
  const claims = await verifyEntitlement(jwt, SECRET);
  assertEquals(claims.email, 'a@b.com');
  assertEquals(claims.status, 'active');
  assertEquals(claims.plan, 'personal');
  assertEquals(claims.deviceId, 'dev-1');
  assertEquals(claims.workspace_id, null);
  assertEquals(claims.workspace_role, null);
  assertEquals(claims.is_workspace_owner, false);
});

Deno.test('signEntitlement → verifyEntitlement round-trips B2B client claims', async () => {
  const payload: EntitlementClaims = {
    email: 'client@corp.com',
    status: 'active',
    plan: 'agency',
    deviceId: 'dev-1',
    workspace_id: 'ws-123',
    workspace_role: 'client',
    workspace_plan_status: 'active',
    workspace_cloud_id: 'cloud-abc',
    workspace_site_name: 'Acme',
    workspace_site_url: 'https://acme.atlassian.net',
    assigned_jira_project_key: 'PROJ',
    assigned_jira_project_name: 'Acme Web App',
    is_workspace_owner: false,
  };
  const jwt = await signEntitlement(payload, SECRET, 60);
  const claims = await verifyEntitlement(jwt, SECRET);
  assertEquals(claims.workspace_role, 'client');
  assertEquals(claims.assigned_jira_project_key, 'PROJ');
  assertEquals(claims.workspace_cloud_id, 'cloud-abc');
  assertEquals(claims.is_workspace_owner, false);
});

Deno.test('verifyEntitlement rejects tampered token', async () => {
  const jwt = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'personal', deviceId: 'd', ...emptyWorkspace },
    SECRET,
    60,
  );
  const tampered = jwt.slice(0, -4) + 'AAAA';
  await assertRejects(() => verifyEntitlement(tampered, SECRET));
});
