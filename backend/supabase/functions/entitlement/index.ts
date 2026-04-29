// entitlement/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { signEntitlement, type EntitlementClaims } from '../_shared/jwt.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { getCallerMembership } from '../_shared/workspaces.ts';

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

  // Register this device (idempotent) with 3-device cap
  const userAgent = req.headers.get('user-agent') ?? 'unknown';
  const label = parseLabel(userAgent);
  const { data: existing } = await supa.from('devices').select('id').eq('id', body.deviceId).maybeSingle();

  if (existing) {
    await supa.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', body.deviceId);
  } else {
    const { count } = await supa
      .from('devices')
      .select('*', { count: 'exact', head: true })
      .eq('account_email', identity.email);
    if ((count ?? 0) >= 3) {
      const { data: list } = await supa
        .from('devices')
        .select('id, label, last_seen_at')
        .eq('account_email', identity.email)
        .order('last_seen_at', { ascending: true });
      return json({ error: 'device_limit_exceeded', devices: list ?? [] }, 403);
    }
    await supa.from('devices').insert({ id: body.deviceId, account_email: identity.email, label });
  }

  // Look up best current subscription
  const { data: subs } = await supa
    .from('subscriptions')
    .select('status, price_id, current_period_end, trial_end, cancel_at_period_end')
    .eq('account_email', identity.email);

  const subStatus = resolveStatus(subs ?? []);

  // Map each currently-active subscription price-id back to a tier. Team +
  // Enterprise are "workspace-eligible" — the admin can create a shared
  // workspace and invite seats. Solo is single-user.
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

  // Check for a currently-valid redeemed license key. Excludes revoked
  // keys and time-boxed promo keys whose access window has elapsed.
  // `access_expires_at IS NULL` is "no expiry" (lifetime promo / regular
  // lifetime key), so those still pass.
  const nowIso = new Date().toISOString();
  const { data: redeemedKey } = await supa
    .from('license_keys')
    .select('key')
    .eq('redeemed_email', identity.email)
    .is('revoked_at', null)
    .or(`access_expires_at.is.null,access_expires_at.gt.${nowIso}`)
    .limit(1)
    .maybeSingle();

  // B2B workspace context — if the user is a workspace member, they get access via the
  // workspace's subscription regardless of personal subscription status.
  const workspaceCtx = await getCallerMembership(supa, identity.email);

  let workspaceIntegration: { cloud_id: string; site_name: string; site_url: string } | null = null;
  if (workspaceCtx) {
    const { data } = await supa
      .from('workspace_integrations')
      .select('cloud_id, site_name, site_url')
      .eq('workspace_id', workspaceCtx.workspace.id)
      .maybeSingle();
    workspaceIntegration = data ?? null;
  }

  // Entitlement resolution: workspace membership overrides personal status for UX purposes,
  // except when the workspace is canceled (then user falls back to their own subscription).
  let effectiveStatus: EntitlementClaims['status'] = 'none';
  let effectivePlan: EntitlementClaims['plan'] = null;

  if (workspaceCtx && workspaceCtx.workspace.plan_status !== 'canceled') {
    // Workspace member inherits the workspace's tier (team or enterprise).
    effectiveStatus = workspaceCtx.workspace.plan_status === 'past_due' ? 'active' : workspaceCtx.workspace.plan_status;
    effectivePlan = (workspaceCtx.workspace.plan_tier as 'team' | 'enterprise' | 'agency') ?? 'team';
  } else if (hasWorkspacePlanSub) {
    // Paid Team / Enterprise subscription but no workspace yet — surface the
    // tier so the UI can prompt first-run setup instead of falling back to
    // the Solo CTA.
    effectiveStatus = subStatus;
    effectivePlan = activeSubTier; // 'team' | 'enterprise'
  } else if (activeSubTier === 'solo') {
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (subStatus !== 'none') {
    // Fallback for legacy subscriptions whose price id isn't in the current
    // env map — treat as Solo so existing paying users don't get blocked.
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (redeemedKey) {
    effectiveStatus = 'active';
    effectivePlan = 'key';
  }

  const claims: EntitlementClaims = {
    email: identity.email,
    status: effectiveStatus,
    plan: effectivePlan,
    deviceId: body.deviceId,
    workspace_id: workspaceCtx?.workspace.id ?? null,
    workspace_role: workspaceCtx?.member.role ?? null,
    workspace_plan_status: workspaceCtx?.workspace.plan_status ?? null,
    workspace_cloud_id: workspaceIntegration?.cloud_id ?? null,
    workspace_site_name: workspaceIntegration?.site_name ?? null,
    workspace_site_url: workspaceIntegration?.site_url ?? null,
    assigned_jira_project_key: workspaceCtx?.member.assigned_jira_project_key ?? null,
    assigned_jira_project_name: workspaceCtx?.member.assigned_jira_project_name ?? null,
    is_workspace_owner: workspaceCtx ? workspaceCtx.workspace.owner_email === identity.email : false,
  };

  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) return json({ error: 'server_misconfig' }, 500);
  const token = await signEntitlement(claims, secret, TOKEN_TTL_SECONDS);

  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

type SubRow = {
  status: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
};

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

function parseLabel(ua: string): string {
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  return `Chrome on ${os}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
