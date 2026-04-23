# Stripe Setup

## Mode

The extension is running in **live mode** as of 2026-04-22. Test-mode products/prices still exist on the Stripe account but no environment references them.

## Products & Prices (live mode)

| Resource | ID | Amount |
|---|---|---|
| Product — Solo | `prod_UNtSrw0SIk7ZzM` | — |
| Solo monthly | `price_1TP7gIQjx6kIN0NYZwGhRcTA` | $5.99/mo |
| Solo annual | `price_1TP7gUQjx6kIN0NYYKfI3iMx` | $59.88/yr (= $4.99/mo) |
| Product — Team | `prod_UNtS20u7jkae2E` | — |
| Team monthly | `price_1TP7ggQjx6kIN0NYgCn1rNDO` | $23.99/mo |
| Team annual | `price_1TP7gtQjx6kIN0NYiVWMrZLp` | $239.88/yr (= $19.99/mo) |
| Product — Enterprise | `prod_UNtSr2sZEALeBR` | — |
| Enterprise monthly | `price_1TP7h5Qjx6kIN0NYseqdl6JB` | $59.99/mo |
| Enterprise annual | `price_1TP7hHQjx6kIN0NYB0BA05Ld` | $599.88/yr (= $49.99/mo) |

7-day trial is injected at Checkout creation time via `subscription_data.trial_period_days: 7` in `create-checkout/index.ts`, not on the price objects.

## Webhook (live mode)

| Resource | Value |
|---|---|
| Endpoint URL | `https://hbieoplhrwygajqripla.supabase.co/functions/v1/stripe-webhook` |
| Endpoint ID | `we_1TP7hYQjx6kIN0NYJHrIX29n` |
| Events | `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` |

Signing secret is stored only as the Supabase secret `STRIPE_WEBHOOK_SECRET`. Stripe only shows the secret at creation time — if lost, delete and recreate the endpoint.

## Supabase secrets in use

```
STRIPE_SECRET_KEY=rk_live_...             # live restricted key
STRIPE_WEBHOOK_SECRET=whsec_...           # from we_1TP7hYQjx6kIN0NYJHrIX29n
STRIPE_PRICE_SOLO_MONTHLY=price_1TP7gIQjx6kIN0NYZwGhRcTA
STRIPE_PRICE_SOLO_ANNUAL=price_1TP7gUQjx6kIN0NYYKfI3iMx
STRIPE_PRICE_TEAM_MONTHLY=price_1TP7ggQjx6kIN0NYgCn1rNDO
STRIPE_PRICE_TEAM_ANNUAL=price_1TP7gtQjx6kIN0NYiVWMrZLp
STRIPE_PRICE_ENTERPRISE_MONTHLY=price_1TP7h5Qjx6kIN0NYseqdl6JB
STRIPE_PRICE_ENTERPRISE_ANNUAL=price_1TP7hHQjx6kIN0NYB0BA05Ld
MARKETING_SITE_URL=https://glitches.studionope.nl
```

All set on project `hbieoplhrwygajqripla`.

## Rolling back to test mode

1. Re-run step 2 in `docs/superpowers/plans/2026-04-13-paywall-extension.md` against the test-mode products (still present at `prod_UKCIDBUTMq6Ke4`, `prod_UM3p71JzQkBT47`, `prod_ULPCaCHlkurf5q`).
2. Swap all `STRIPE_*` Supabase secrets back to their test-mode values.
3. Recreate a test-mode webhook endpoint; swap `STRIPE_WEBHOOK_SECRET`.
