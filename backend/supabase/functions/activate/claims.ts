import { type EntitlementClaims } from '../_shared/jwt.ts';
import { getCallerMembership } from '../_shared/workspaces.ts';
import { serviceClient } from '../_shared/supabase.ts';

type SubRow = {
  status: string;
  price_id: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
};

export async function resolveClaims(
  supa: ReturnType<typeof serviceClient>,
  { email, deviceId }: { email: string; deviceId: string },
): Promise<EntitlementClaims> {
  const { data: subs } = await supa
    .from('subscriptions')
    .select('status, price_id, current_period_end, trial_end, cancel_at_period_end')
    .eq('account_email', email);

  const subStatus = resolveStatus((subs ?? []) as SubRow[]);

  const tierByPriceId = new Map<string, 'solo' | 'team' | 'enterprise'>();
  const push = (tier: 'solo' | 'team' | 'enterprise', envKey: string) => {
    const id = Deno.env.get(envKey);
    if (id) tierByPriceId.set(id, tier);
  };
  push('solo', 'STRIPE_PRICE_SOLO_MONTHLY');
  push('solo', 'STRIPE_PRICE_SOLO_ANNUAL');
  push('team', 'STRIPE_PRICE_TEAM_MONTHLY');
  push('team', 'STRIPE_PRICE_TEAM_ANNUAL');
  push('enterprise', 'STRIPE_PRICE_ENTERPRISE_MONTHLY');
  push('enterprise', 'STRIPE_PRICE_ENTERPRISE_ANNUAL');

  const activeSub = (subs ?? []).find(
    s =>
      (s.status === 'active' || s.status === 'trialing') &&
      s.current_period_end &&
      new Date(s.current_period_end).getTime() > Date.now() &&
      tierByPriceId.has(s.price_id),
  );
  const activeSubTier = activeSub ? (tierByPriceId.get(activeSub.price_id) ?? null) : null;
  const hasWorkspacePlanSub = activeSubTier === 'team' || activeSubTier === 'enterprise';

  const { data: redeemedKey } = await supa
    .from('license_keys')
    .select('key, type')
    .eq('owner_email', email)
    .is('revoked_at', null)
    .in('type', ['lifetime'])
    .limit(1)
    .maybeSingle();

  const workspaceCtx = await getCallerMembership(supa, email);

  let workspaceIntegration: { cloud_id: string; site_name: string; site_url: string } | null = null;
  if (workspaceCtx) {
    const { data } = await supa
      .from('workspace_integrations')
      .select('cloud_id, site_name, site_url')
      .eq('workspace_id', workspaceCtx.workspace.id)
      .maybeSingle();
    workspaceIntegration = data ?? null;
  }

  let effectiveStatus: EntitlementClaims['status'] = 'none';
  let effectivePlan: EntitlementClaims['plan'] = null;

  if (workspaceCtx && workspaceCtx.workspace.plan_status !== 'canceled') {
    effectiveStatus = workspaceCtx.workspace.plan_status === 'past_due' ? 'active' : workspaceCtx.workspace.plan_status;
    effectivePlan = (workspaceCtx.workspace.plan_tier as 'team' | 'enterprise' | 'agency') ?? 'team';
  } else if (hasWorkspacePlanSub) {
    effectiveStatus = subStatus;
    effectivePlan = activeSubTier;
  } else if (activeSubTier === 'solo') {
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (subStatus !== 'none') {
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (redeemedKey) {
    effectiveStatus = 'active';
    effectivePlan = 'key';
  }

  return {
    email,
    status: effectiveStatus,
    plan: effectivePlan,
    deviceId,
    workspace_id: workspaceCtx?.workspace.id ?? null,
    workspace_role: workspaceCtx?.member.role ?? null,
    workspace_plan_status: workspaceCtx?.workspace.plan_status ?? null,
    workspace_cloud_id: workspaceIntegration?.cloud_id ?? null,
    workspace_site_name: workspaceIntegration?.site_name ?? null,
    workspace_site_url: workspaceIntegration?.site_url ?? null,
    assigned_jira_project_key: workspaceCtx?.member.assigned_jira_project_key ?? null,
    assigned_jira_project_name: workspaceCtx?.member.assigned_jira_project_name ?? null,
    is_workspace_owner: workspaceCtx ? workspaceCtx.workspace.owner_email === email : false,
  };
}

function resolveStatus(subs: SubRow[]): EntitlementClaims['status'] {
  const now = Date.now();
  const active = subs.find(
    s =>
      (s.status === 'active' || s.status === 'trialing') &&
      s.current_period_end &&
      new Date(s.current_period_end).getTime() > now,
  );
  if (!active) return 'none';
  if (active.status === 'trialing') return 'trialing';
  return 'active';
}
