// stripe-webhook/index.ts
import { generateLicenseKey } from '../_shared/license-key.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';
import type { EmailContext } from '../_shared/email-templates.ts';
import { stripeClient } from '../_shared/stripe.ts';
import { serviceClient } from '../_shared/supabase.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// Send the activation email for `key` and stamp activation_email_sent_at on
// success. Returns false on failure so the caller can return a non-2xx and let
// Stripe's own retry engine redeliver the event (exponential backoff, up to 3
// days, then surfaced in the Stripe dashboard). The stamp makes redelivery
// idempotent — a retry re-attempts a failed send but never duplicates a
// successful one.
async function trySendActivation(
  supa: SupabaseClient,
  email: string,
  key: string,
  context: EmailContext,
): Promise<boolean> {
  try {
    await sendActivationEmail({ email, key, context });
    await supa.from('license_keys').update({ activation_email_sent_at: new Date().toISOString() }).eq('key', key);
    return true;
  } catch (e) {
    console.error('send_activation_failed', email, e);
    return false;
  }
}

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
    console.error('stripe_webhook_bad_signature', String(e));
    return new Response('bad_signature', { status: 400 });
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
      items: {
        data: Array<{
          price: { id: string };
          current_period_end?: number;
        }>;
      };
      // Top-level `current_period_end` was removed when Stripe rolled out the
      // flexible billing mode. Fall back to item-level if missing.
      current_period_end?: number;
      trial_end: number | null;
      cancel_at_period_end: boolean;
    };
    const customer = (await stripe.customers.retrieve(sub.customer as string)) as { email?: string };
    if (!customer.email) return new Response('no_email', { status: 200 });

    const periodEnd = sub.current_period_end ?? sub.items.data[0]?.current_period_end;
    if (!periodEnd) return new Response('no_period_end', { status: 200 });

    const ownerEmail = customer.email.toLowerCase();
    await supa.from('accounts').upsert({ email: ownerEmail });
    await supa.from('subscriptions').upsert({
      stripe_subscription_id: sub.id,
      account_email: ownerEmail,
      stripe_customer_id: sub.customer as string,
      status: sub.status,
      price_id: sub.items.data[0]?.price.id ?? '',
      current_period_end: new Date(periodEnd * 1000).toISOString(),
      trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    });

    // Propagate status to any workspace bound to this Stripe customer, but
    // only if the changed subscription is a workspace-tier plan (Team or
    // Enterprise). A Solo cancellation should never freeze a shared
    // workspace.
    const workspacePriceIds = [
      Deno.env.get('STRIPE_PRICE_TEAM_MONTHLY'),
      Deno.env.get('STRIPE_PRICE_TEAM_ANNUAL'),
      Deno.env.get('STRIPE_PRICE_ENTERPRISE_MONTHLY'),
      Deno.env.get('STRIPE_PRICE_ENTERPRISE_ANNUAL'),
    ].filter((x): x is string => !!x);
    const changedPriceId = sub.items.data[0]?.price.id;
    const changedIsWorkspacePlan = !!changedPriceId && workspacePriceIds.includes(changedPriceId);

    if (changedIsWorkspacePlan) {
      // Match on stripe_customer_id (immutable, unique per Customer), NOT
      // customer.email — email is user-settable at Stripe Checkout, so
      // joining on it would let anyone who creates a Stripe customer with
      // a victim's email flip the victim's workspace plan_status on
      // lifecycle events (see 0006_workspace_stripe_customer.sql).
      const { data: ownedWorkspace } = await supa
        .from('workspaces')
        .select('id, plan_status')
        .eq('stripe_customer_id', sub.customer as string)
        .is('deleted_at', null)
        .maybeSingle();

      if (ownedWorkspace) {
        const patch: Record<string, unknown> = { plan_status: sub.status };
        if (sub.status === 'past_due' && ownedWorkspace.plan_status !== 'past_due') {
          patch.past_due_since = new Date().toISOString();
        }
        if (sub.status !== 'past_due') {
          patch.past_due_since = null;
        }
        await supa.from('workspaces').update(patch).eq('id', ownedWorkspace.id);
      }
    }

    // Mint license key(s) on subscription.created. Idempotent: checks for an
    // existing active key before inserting so Stripe retries are safe.
    if (event.type === 'customer.subscription.created') {
      if (!changedIsWorkspacePlan) {
        // Solo plan: one key bound to owner_email.
        const { data: existing } = await supa
          .from('license_keys')
          .select('key, activation_email_sent_at')
          .eq('owner_email', ownerEmail)
          .eq('type', 'solo')
          .is('revoked_at', null)
          .maybeSingle();

        let key = existing?.key as string | undefined;
        if (!key) {
          key = generateLicenseKey();
          await supa.from('license_keys').insert({ key, type: 'solo', owner_email: ownerEmail });
          await supa.from('accounts').update({ license_key: key }).eq('email', ownerEmail);
        }
        // Send outside the mint guard, gated by the idempotency stamp. On
        // failure return non-2xx so Stripe retries the event until it lands.
        if (!existing?.activation_email_sent_at) {
          if (!(await trySendActivation(supa, ownerEmail, key, { type: 'solo' }))) {
            return new Response('email_send_failed', { status: 500 });
          }
        }
      } else {
        // Team / Enterprise: bootstrap a workspace + admin member + workspace key.
        // Tier / seat-limit mapping mirrors create-workspace/index.ts.
        const teamIds = [Deno.env.get('STRIPE_PRICE_TEAM_MONTHLY'), Deno.env.get('STRIPE_PRICE_TEAM_ANNUAL')].filter(
          (x): x is string => !!x,
        );
        const planTier: 'team' | 'enterprise' = teamIds.includes(changedPriceId!) ? 'team' : 'enterprise';
        const seatLimit = planTier === 'team' ? 10 : 25;

        // Idempotent workspace lookup/create keyed on stripe_customer_id —
        // immutable per Customer, unlike customer.email which is
        // user-settable at Checkout.
        const { data: existingWs } = await supa
          .from('workspaces')
          .select('id')
          .eq('stripe_customer_id', sub.customer as string)
          .is('deleted_at', null)
          .maybeSingle();

        let workspaceId: string | null = null;
        if (existingWs) {
          workspaceId = existingWs.id;
        } else {
          const { data: ws, error: wsErr } = await supa
            .from('workspaces')
            .insert({
              name: `${ownerEmail}'s workspace`,
              owner_email: ownerEmail,
              plan_tier: planTier,
              plan_status: sub.status,
              seat_limit: seatLimit,
              stripe_customer_id: sub.customer as string,
            })
            .select('id')
            .single();
          if (wsErr || !ws) {
            console.error('workspace_create_failed', ownerEmail, wsErr);
            return new Response('ok', { status: 200 });
          }
          workspaceId = ws.id;
          await supa
            .from('workspace_members')
            .upsert(
              { workspace_id: workspaceId, email: ownerEmail, role: 'admin' },
              { onConflict: 'workspace_id,email' },
            );
        }

        if (workspaceId) {
          const { data: existingKey } = await supa
            .from('license_keys')
            .select('key, activation_email_sent_at')
            .eq('workspace_id', workspaceId)
            .is('revoked_at', null)
            .maybeSingle();

          let key = existingKey?.key as string | undefined;
          if (!key) {
            key = generateLicenseKey();
            await supa.from('license_keys').insert({
              key,
              type: 'workspace',
              workspace_id: workspaceId,
              owner_email: ownerEmail,
              seat_limit: seatLimit,
            });
          }
          if (!existingKey?.activation_email_sent_at) {
            if (!(await trySendActivation(supa, ownerEmail, key, { type: 'workspace_admin_bootstrap' }))) {
              return new Response('email_send_failed', { status: 500 });
            }
          }
        }
      }
    }

    // Revoke keys on subscription.deleted. Workspace plans revoke the
    // workspace-scoped key (matched via stripe_customer_id); solo plans
    // revoke the owner_email-scoped key.
    if (event.type === 'customer.subscription.deleted') {
      if (changedIsWorkspacePlan) {
        const { data: ownedWs } = await supa
          .from('workspaces')
          .select('id')
          .eq('stripe_customer_id', sub.customer as string)
          .is('deleted_at', null)
          .maybeSingle();
        if (ownedWs) {
          await supa
            .from('license_keys')
            .update({ revoked_at: new Date().toISOString() })
            .eq('workspace_id', ownedWs.id)
            .is('revoked_at', null);
        }
      } else {
        await supa
          .from('license_keys')
          .update({ revoked_at: new Date().toISOString() })
          .eq('owner_email', ownerEmail)
          .eq('type', 'solo')
          .is('revoked_at', null);
      }
    }
  }

  // -----------------------------------------------------------------------
  // One-time payments (Solo lifetime). Subscriptions never produce
  // `checkout.session.completed` with mode=payment, so the only event
  // handled here is the lifetime purchase. We gate on metadata.app +
  // metadata.plan so a future one-time SKU can't accidentally provision a
  // lifetime key for the wrong product.
  // -----------------------------------------------------------------------
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as {
      id: string;
      mode: 'payment' | 'subscription' | 'setup';
      payment_status: string;
      customer: string | null;
      customer_details: { email?: string | null } | null;
      metadata: Record<string, string> | null;
    };

    if (
      session.mode === 'payment' &&
      session.payment_status === 'paid' &&
      session.metadata?.app === 'glitches' &&
      session.metadata?.plan === 'solo-lifetime'
    ) {
      const ownerEmail = session.customer_details?.email?.toLowerCase();
      if (!ownerEmail) {
        console.error('lifetime_checkout_no_email', session.id);
        return new Response('ok', { status: 200 });
      }

      // Idempotent: Stripe retries this event on 5xx, and a second checkout
      // by the same email shouldn't issue a second lifetime. Match on
      // owner_email + type + active.
      const { data: existing } = await supa
        .from('license_keys')
        .select('key, activation_email_sent_at')
        .eq('owner_email', ownerEmail)
        .eq('type', 'lifetime')
        .is('revoked_at', null)
        .maybeSingle();

      let key = existing?.key as string | undefined;
      if (!key) {
        key = generateLicenseKey();
        await supa.from('accounts').upsert({ email: ownerEmail });
        await supa.from('license_keys').insert({
          key,
          type: 'lifetime',
          owner_email: ownerEmail,
          note: `stripe checkout ${session.id}`,
        });
        await supa.from('accounts').update({ license_key: key }).eq('email', ownerEmail);
      }

      // Send outside the mint guard, gated by the idempotency stamp. On
      // failure return non-2xx so Stripe retries the event until it lands.
      if (!existing?.activation_email_sent_at) {
        if (!(await trySendActivation(supa, ownerEmail, key, { type: 'lifetime' }))) {
          return new Response('email_send_failed', { status: 500 });
        }
      }
    }
  }

  return new Response('ok', { status: 200 });
});
