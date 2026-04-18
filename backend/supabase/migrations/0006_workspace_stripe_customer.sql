-- Bind each workspace to the Stripe customer that paid for it.
--
-- Previously `stripe-webhook` used `customer.email` as the join key to find
-- which workspace to mutate on subscription-lifecycle events. Email is
-- mutable and not unique in Stripe, which let an unauthenticated caller of
-- `create-checkout` (fix shipped in the same PR) force the webhook to point
-- at a victim's workspace by creating a Stripe customer with the victim's
-- email. Pivoting on `stripe_customer_id` (immutable, unique per Customer)
-- closes that path.

alter table public.workspaces
  add column if not exists stripe_customer_id text;

create index if not exists workspaces_stripe_customer_idx
  on public.workspaces (stripe_customer_id)
  where stripe_customer_id is not null;
