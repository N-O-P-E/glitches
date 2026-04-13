# Paywall Architecture

## Overview

Visual Issue Reporter is a paid Chrome extension. Access is granted via:
1. **Stripe subscription** — 7-day free trial, then $12.99/mo or $9.99/mo billed annually ($119.88/yr).
2. **License key** — single-use `NOPE-XXXX-XXXX-XXXX` codes that grant lifetime access (for legacy users, partners, and press).

## Sign-in flow

```
Extension                      Google OAuth              Supabase Edge Function    Postgres
   │                                  │                          │                     │
   │  chrome.identity.getAuthToken   │                          │                     │
   │  (first time: consent screen)   │                          │                     │
   │──────────────────────────────→  │                          │                     │
   │  ← access_token                 │                          │                     │
   │                                                                                  │
   │  POST /entitlement { accessToken, deviceId }                                    │
   │───────────────────────────────────────────────────→ verify token                │
   │                                                     via Google userinfo         │
   │                                                     ──────────────→             │
   │                                                     ← verified email            │
   │                                                                                 │
   │                                                     upsert account → devices    │
   │                                                     (enforce 3 cap)             │
   │                                                     ──────────────────────────→ │
   │                                                                                 │
   │                                                     lookup subscriptions +      │
   │                                                     redeemed license keys       │
   │                                                     ──────────────────────────→ │
   │                                                                                 │
   │                                                     sign JWT (24h TTL)          │
   │  ← { token, claims, expiresIn }                                                 │
   │                                                                                 │
   │  Cache JWT in chrome.storage.local                                              │
   │  Show main UI (if status='active'|'trialing')                                   │
   │  or PaywallView otherwise                                                       │
```

## Checkout flow

1. User clicks "Choose a plan" in extension → opens `visual-issue-reporter.studionope.nl/pricing` in new tab.
2. Marketing page POSTs to `create-checkout` Edge Function with `{ email, plan }`.
3. Edge Function creates a Stripe Checkout Session with 7-day trial and returns the URL.
4. User completes checkout with a Google-associated email.
5. Stripe fires `customer.subscription.created` webhook → `stripe-webhook` Edge Function upserts the subscription into `public.subscriptions`.
6. User returns to extension → reloads entitlement (stale JWT expires in 24h, or user signs out/in) → `status: 'trialing'` → gate opens.

## License key flow

1. Admin runs `deno run --allow-net --allow-env backend/scripts/mint-keys.ts --count N --note "..."` → N keys printed + inserted into `license_keys`.
2. Admin shares a key with a user.
3. User signs in → PaywallView → "I have a license key" → paste → POST to `redeem-key`.
4. Atomic update: sets `redeemed_at` and `redeemed_email` if `redeemed_at IS NULL`. Idempotent: second redeem attempt returns `invalid_or_redeemed`.
5. Next entitlement fetch sees the redeemed key in the user's account → `status: 'active'`, `plan: 'key'`.

## Database schema

See migrations in `backend/supabase/migrations/`:

- `0001_accounts.sql` — one row per Google-authenticated user. Email is the PK.
- `0002_devices.sql` — one row per extension install per account. Capped at 3 per account.
- `0003_subscriptions.sql` — mirror of Stripe subscriptions, kept in sync via webhook.
- `0004_license_keys.sql` — single-use lifetime keys. `redeemed_email` is set atomically on first claim.

## Backend endpoints

All hosted as Supabase Edge Functions on project `glitches` (`hbieoplhrwygajqripla`):

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /entitlement` | Google access token | Register device, look up subscription/key, return entitlement JWT |
| `POST /create-checkout` | — | Create a Stripe Checkout Session (called by marketing site) |
| `POST /stripe-webhook` | Stripe signature | Keep `subscriptions` table in sync with Stripe |
| `POST /redeem-key` | Google access token | Atomic single-use key claim |
| `POST /list-devices` | Google access token | List devices for the signed-in account |
| `POST /remove-device` | Google access token | Remove a device from the signed-in account |

## Environment variables

Set on Supabase project via `supabase secrets set`:

- `ENTITLEMENT_JWT_SECRET` — HMAC secret for entitlement JWTs (HS256)
- `STRIPE_SECRET_KEY` — Stripe API key (currently `sk_test_...` — test mode)
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook signing secret
- `STRIPE_PRICE_PERSONAL_MONTHLY` — Stripe price ID for monthly plan
- `STRIPE_PRICE_PERSONAL_ANNUAL` — Stripe price ID for annual plan
- `MARKETING_SITE_URL` — base URL for success/cancel redirects (currently `https://visual-issue-reporter.studionope.nl`)

See `backend/.env.example`.

## Running a real sign-in locally

1. Build the extension: `pnpm build`
2. Load `dist/` as unpacked in `chrome://extensions` (Developer mode on). Extension ID should be `ielbfjojgjecgfkhojnmlcmfgfldjaji`.
3. Open the side panel on any page.
4. Click "Continue with Google" → consent screen → signed in.
5. If you have no Stripe subscription, you'll see PaywallView. To test: either (a) complete a test-mode Stripe Checkout with card `4242 4242 4242 4242`, or (b) mint a license key and redeem it.

## Runbooks

### Grant someone lifetime free access

Use when giving press/friends/early users free access:

```bash
cd backend
SUPABASE_URL=https://hbieoplhrwygajqripla.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service role key> \
deno run --allow-net --allow-env scripts/mint-keys.ts --count 1 --note "For <name>"
```

Send the printed key to the recipient. They redeem it once in the extension.

### Revoke a subscription

Cancel it in Stripe Dashboard (or via `stripe subscriptions cancel <sub_id>`). Within a few seconds the `customer.subscription.updated` webhook updates our mirror. The user's cached 24h JWT still works until it expires, so full revocation takes up to 24h unless they sign out manually.

### Unlock a user stuck at device-limit

If a user is locked out, they can use Settings → Account → Remove device. Alternatively, you can delete a device row directly:

```sql
DELETE FROM devices WHERE account_email = 'user@example.com' AND id = '<device uuid>';
```

### Flip from test mode to live mode

1. Get live API key: `stripe config --list | grep live_mode_api_key` (under `[default]`).
2. Re-run Task 12 commands using the live key (create product, prices, webhook).
3. Update Supabase secrets:

```bash
cd backend
supabase secrets set \
  STRIPE_SECRET_KEY=sk_live_... \
  STRIPE_WEBHOOK_SECRET=whsec_... \
  STRIPE_PRICE_PERSONAL_MONTHLY=price_... \
  STRIPE_PRICE_PERSONAL_ANNUAL=price_...
```

No code changes required. Re-deploy functions is optional (they pick up secrets on cold start).
