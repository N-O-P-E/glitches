# Stripe Setup

## Test vs Live

The extension is currently in **test mode**. All references to Stripe resources (product, prices, webhook endpoint) in this doc and in Supabase function secrets point to test-mode objects.

To go live:
1. Repeat steps 2–5 below using the **live-mode** API key (`stripe config --list` → `live_mode_api_key` under `[default]`).
2. Re-run step 6 with the live product's price IDs and a new webhook secret.
3. No code changes needed — the backend reads env vars.

## Products & Prices (test mode)

| Resource | ID | Notes |
|---|---|---|
| Product | `prod_UKCIDBUTMq6Ke4` | Visual Issue Reporter — Personal |
| Monthly price | `price_1TLXuRQjx6kIN0NYGMUnJvSc` | $12.99/mo recurring |
| Annual price | `price_1TLXucQjx6kIN0NYTL8gcFFw` | $119.88/yr recurring (shown to users as "$9.99/mo billed annually") |

## Webhook (test mode)

| Resource | Value |
|---|---|
| Endpoint URL | `https://hbieoplhrwygajqripla.supabase.co/functions/v1/stripe-webhook` |
| Endpoint ID | `we_1TLXupQjx6kIN0NYFGf39f4T` |
| Events | `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`, `invoice.payment_failed` |

Signing secret is stored only as a Supabase secret (`STRIPE_WEBHOOK_SECRET`). Retrieve again via:
```
stripe webhook_endpoints retrieve we_1TLXupQjx6kIN0NYFGf39f4T --api-key $STRIPE_TEST_KEY
```
(Note: Stripe only shows the webhook signing secret at creation time; after that it's opaque. If lost, recreate the endpoint.)

## Supabase secrets in use

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PERSONAL_MONTHLY=price_1TLXuRQjx6kIN0NYGMUnJvSc
STRIPE_PRICE_PERSONAL_ANNUAL=price_1TLXucQjx6kIN0NYTL8gcFFw
MARKETING_SITE_URL=https://visual-issue-reporter.studionope.nl
ENTITLEMENT_JWT_SECRET=<set in Task 6>
```

All set on project `hbieoplhrwygajqripla`.
