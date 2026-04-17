// create-workspace/index.ts
//
// First-run setup for an admin who just bought a Team or Enterprise plan.
// Input:  { googleAccessToken, name, cloudId, siteName, siteUrl }
// Output: { workspace, member }
//
// Validates: caller has a workspace-eligible subscription (Team or Enterprise),
//            caller isn't already in a workspace.
// Creates:   workspaces row (plan_tier + seat_limit derived from the
//            subscription's price id) + workspace_integrations row +
//            admin member row (owner).

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, getCallerMembership } from '../_shared/workspaces.ts';

type WorkspaceTier = 'team' | 'enterprise';

const tierByPriceId = (): Map<string, { tier: WorkspaceTier; seatLimit: number }> => {
  const map = new Map<string, { tier: WorkspaceTier; seatLimit: number }>();
  const add = (tier: WorkspaceTier, seatLimit: number, envKey: string) => {
    const id = Deno.env.get(envKey);
    if (id) map.set(id, { tier, seatLimit });
  };
  add('team', 10, 'STRIPE_PRICE_TEAM_MONTHLY');
  add('team', 10, 'STRIPE_PRICE_TEAM_ANNUAL');
  add('enterprise', 25, 'STRIPE_PRICE_ENTERPRISE_MONTHLY');
  add('enterprise', 25, 'STRIPE_PRICE_ENTERPRISE_ANNUAL');
  return map;
};

interface Body {
  googleAccessToken?: string;
  name?: string;
  cloudId?: string;
  siteName?: string;
  siteUrl?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.googleAccessToken || !body.name || !body.cloudId || !body.siteName || !body.siteUrl) {
      return json({ error: 'missing_fields' }, 400);
    }

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    // Caller must not already be in a workspace
    const existing = await getCallerMembership(supa, email);
    if (existing) throw new WorkspaceError('already_in_workspace', 409);

    // Verify the caller has an active/trialing workspace-eligible subscription
    // (Team or Enterprise; Solo doesn't own a workspace). Price IDs come from
    // per-tier Supabase secrets — absence of all four disables workspace
    // creation entirely (safer than a permissive default).
    const priceIdMap = tierByPriceId();
    if (priceIdMap.size === 0)
      throw new WorkspaceError('server_misconfig', 500, 'STRIPE_PRICE_TEAM_* / _ENTERPRISE_* not set');

    const { data: subs, error: subErr } = await supa
      .from('subscriptions')
      .select('status, price_id, stripe_customer_id')
      .eq('account_email', email)
      .in('status', ['trialing', 'active']);
    if (subErr) throw new WorkspaceError('db_error', 500, subErr.message);
    const sub = (subs ?? []).find(s => priceIdMap.has(s.price_id));
    if (!sub) throw new WorkspaceError('no_workspace_subscription', 402);
    const tierConfig = priceIdMap.get(sub.price_id)!;

    await supa.from('accounts').upsert({ email });

    // Transactional-ish: create workspace, then member, then integration.
    // Supabase JS doesn't expose explicit transactions, so order matters for cleanup on failure.
    // `stripe_customer_id` is the immutable join key the webhook uses to
    // locate the workspace on subscription-lifecycle events — never trust
    // `customer.email` for that, it's user-settable in Stripe Checkout.
    const { data: ws, error: wsErr } = await supa
      .from('workspaces')
      .insert({
        name: body.name.trim().slice(0, 120),
        owner_email: email,
        plan_tier: tierConfig.tier,
        plan_status: sub.status,
        seat_limit: tierConfig.seatLimit,
        stripe_customer_id: sub.stripe_customer_id ?? null,
      })
      .select('*')
      .single();
    if (wsErr || !ws) throw new WorkspaceError('db_error', 500, wsErr?.message ?? 'workspace_insert_failed');

    const { error: memberErr } = await supa.from('workspace_members').insert({
      workspace_id: ws.id,
      email,
      role: 'admin',
    });
    if (memberErr) {
      await supa.from('workspaces').delete().eq('id', ws.id);
      throw new WorkspaceError('db_error', 500, memberErr.message);
    }

    const { error: intErr } = await supa.from('workspace_integrations').insert({
      workspace_id: ws.id,
      cloud_id: body.cloudId,
      site_name: body.siteName,
      site_url: body.siteUrl,
      connected_by_email: email,
    });
    if (intErr) {
      await supa.from('workspaces').delete().eq('id', ws.id);
      throw new WorkspaceError('db_error', 500, intErr.message);
    }

    return json({ ok: true, workspace: ws });
  } catch (err) {
    return errorResponse(err);
  }
});
