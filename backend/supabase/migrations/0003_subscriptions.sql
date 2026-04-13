-- 0003_subscriptions.sql
create table public.subscriptions (
  stripe_subscription_id  text primary key,
  account_email           text not null references public.accounts(email) on delete cascade,
  stripe_customer_id      text not null,
  status                  text not null,         -- trialing | active | past_due | canceled | unpaid
  price_id                text not null,
  current_period_end      timestamptz,
  trial_end               timestamptz,
  cancel_at_period_end    boolean not null default false,
  updated_at              timestamptz not null default now()
);

create index subscriptions_by_email on public.subscriptions(account_email);

comment on table public.subscriptions is 'Mirror of Stripe subscriptions — source of truth is Stripe, kept in sync via webhook.';
