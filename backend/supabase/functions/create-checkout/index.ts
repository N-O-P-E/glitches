// create-checkout/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { stripeClient } from '../_shared/stripe.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const body = (await req.json().catch(() => null)) as { email?: string; plan?: 'monthly' | 'annual' } | null;
  if (!body?.email || !body.plan) return json({ error: 'missing_fields' }, 400);

  const priceId =
    body.plan === 'monthly'
      ? Deno.env.get('STRIPE_PRICE_PERSONAL_MONTHLY')
      : Deno.env.get('STRIPE_PRICE_PERSONAL_ANNUAL');
  if (!priceId) return json({ error: 'server_misconfig' }, 500);

  const siteUrl = Deno.env.get('MARKETING_SITE_URL') ?? 'https://visual-issue-reporter.studionope.nl';

  const session = await stripeClient().checkout.sessions.create({
    mode: 'subscription',
    customer_email: body.email.toLowerCase(),
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: { trial_period_days: 7 },
    success_url: `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/cancelled`,
    allow_promotion_codes: true,
    metadata: { app: 'visual-issue-reporter' },
  });

  return json({ url: session.url });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
