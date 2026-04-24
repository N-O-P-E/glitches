// create-checkout/index.ts
// Starts a Stripe Checkout session from the public marketing pricing page.
//
// This endpoint is intentionally unauthenticated: pre-purchase users don't
// have an entitlement JWT yet. Stripe Checkout collects the buyer's email
// itself and creates the customer record; the webhook then provisions the
// account from that Stripe-verified email. A stray POST here at worst
// produces an abandoned Stripe Checkout session — no account changes
// until Stripe confirms payment.
//
// Accepts six plan codes — three tiers (solo / team / enterprise) × two
// cadences (monthly / annual). Each maps to a Stripe price id via a
// Supabase secret; absence of the secret makes that plan unreachable.

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { stripeClient } from '../_shared/stripe.ts';

type Plan =
  | 'solo-monthly'
  | 'solo-annual'
  | 'team-monthly'
  | 'team-annual'
  | 'enterprise-monthly'
  | 'enterprise-annual';

const PRICE_ENV: Record<Plan, string> = {
  'solo-monthly': 'STRIPE_PRICE_SOLO_MONTHLY',
  'solo-annual': 'STRIPE_PRICE_SOLO_ANNUAL',
  'team-monthly': 'STRIPE_PRICE_TEAM_MONTHLY',
  'team-annual': 'STRIPE_PRICE_TEAM_ANNUAL',
  'enterprise-monthly': 'STRIPE_PRICE_ENTERPRISE_MONTHLY',
  'enterprise-annual': 'STRIPE_PRICE_ENTERPRISE_ANNUAL',
};

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const body = (await req.json().catch(() => null)) as { plan?: Plan } | null;
  if (!body?.plan) return json({ error: 'missing_fields' }, 400);

  const envKey = PRICE_ENV[body.plan];
  if (!envKey) return json({ error: 'invalid_plan' }, 400);

  const priceId = Deno.env.get(envKey);
  if (!priceId) return json({ error: 'server_misconfig', message: `${envKey} not set` }, 500);

  const siteUrl = Deno.env.get('MARKETING_SITE_URL') ?? 'https://glitches.studionope.nl';

  // No `customer_email` — Stripe Checkout prompts the buyer and creates the
  // customer record itself. The stripe-webhook reads `customer_details.email`
  // from the completed session to provision the account.
  try {
    const session = await stripeClient().checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: { trial_period_days: 7 },
      success_url: `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/cancelled`,
      allow_promotion_codes: true,
      metadata: { app: 'glitches', plan: body.plan },
    });
    return json({ url: session.url });
  } catch (e) {
    const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    console.error('create_checkout_failed', body.plan, priceId, msg);
    return json({ error: 'stripe_error', message: msg, plan: body.plan, priceIdPresent: !!priceId }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
