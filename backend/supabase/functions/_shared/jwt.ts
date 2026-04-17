// jwt.ts
import { SignJWT, jwtVerify } from 'https://deno.land/x/jose@v5.9.6/index.ts';

export type EntitlementClaims = {
  email: string;
  status: 'active' | 'trialing' | 'expired' | 'none';
  // 'personal' / 'agency' are retained as aliases for existing JWTs in the
  // wild (24h TTL); new issuances use 'solo' / 'team' / 'enterprise'.
  plan: 'solo' | 'team' | 'enterprise' | 'personal' | 'agency' | 'key' | null;
  deviceId: string;
  // B2B workspace context — all null for B2C users.
  workspace_id: string | null;
  workspace_role: 'admin' | 'employee' | 'client' | null;
  workspace_plan_status: 'trialing' | 'active' | 'past_due' | 'canceled' | null;
  workspace_cloud_id: string | null;
  workspace_site_name: string | null;
  workspace_site_url: string | null;
  assigned_jira_project_key: string | null;
  assigned_jira_project_name: string | null;
  is_workspace_owner: boolean;
};

export async function signEntitlement(
  claims: EntitlementClaims,
  secret: string,
  expirySeconds: number,
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return await new SignJWT(claims as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expirySeconds)
    .sign(key);
}

export async function verifyEntitlement(token: string, secret: string): Promise<EntitlementClaims> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key);
  return {
    email: String(payload.email),
    status: payload.status as EntitlementClaims['status'],
    plan: (payload.plan ?? null) as EntitlementClaims['plan'],
    deviceId: String(payload.deviceId),
    workspace_id: (payload.workspace_id ?? null) as string | null,
    workspace_role: (payload.workspace_role ?? null) as EntitlementClaims['workspace_role'],
    workspace_plan_status: (payload.workspace_plan_status ?? null) as EntitlementClaims['workspace_plan_status'],
    workspace_cloud_id: (payload.workspace_cloud_id ?? null) as string | null,
    workspace_site_name: (payload.workspace_site_name ?? null) as string | null,
    workspace_site_url: (payload.workspace_site_url ?? null) as string | null,
    assigned_jira_project_key: (payload.assigned_jira_project_key ?? null) as string | null,
    assigned_jira_project_name: (payload.assigned_jira_project_name ?? null) as string | null,
    is_workspace_owner: Boolean(payload.is_workspace_owner),
  };
}
