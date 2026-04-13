// stripe-webhook/index.ts
import { stripeClient } from '../_shared/stripe.ts';
import { serviceClient } from '../_shared/supabase.ts';

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('method_not_allowed', { status: 405 });

  const sig = req.headers.get('stripe-signature');
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!sig || !secret) return new Response('misconfig', { status: 500 });

  const raw = await req.text();
  const stripe = stripeClient();
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, sig, secret);
  } catch (e) {
    return new Response(`bad_signature: ${e}`, { status: 400 });
  }

  const supa = serviceClient();

  if (
    event.type === 'customer.subscription.created' ||
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted'
  ) {
    const sub = event.data.object as {
      id: string;
      customer: string;
      status: string;
      items: { data: Array<{ price: { id: string } }> };
      current_period_end: number;
      trial_end: number | null;
      cancel_at_period_end: boolean;
    };
    const customer = (await stripe.customers.retrieve(sub.customer as string)) as { email?: string };
    if (!customer.email) return new Response('no_email', { status: 200 });

    await supa.from('accounts').upsert({ email: customer.email.toLowerCase() });
    await supa.from('subscriptions').upsert({
      stripe_subscription_id: sub.id,
      account_email: customer.email.toLowerCase(),
      stripe_customer_id: sub.customer as string,
      status: sub.status,
      price_id: sub.items.data[0]?.price.id ?? '',
      current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
      trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    });
  }

  return new Response('ok', { status: 200 });
});
