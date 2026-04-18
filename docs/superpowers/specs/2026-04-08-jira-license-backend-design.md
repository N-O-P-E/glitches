# JIRA License Backend Design

**Date:** 2026-04-08
**Status:** Draft
**Repo:** studionope.nl (separate from visual-issue-reporter)

## Overview

Server-side backend for selling and validating JIRA integration licenses for the Visual Issue Reporter Chrome extension. Handles Stripe payments, license key generation, storage, and validation.

## 1. Stripe Setup

### Product

Create in Stripe Dashboard:
- **Product name:** Visual Issue Reporter — JIRA Integration
- **Pricing:** One-time payment (you decide the price)
- **Metadata key:** `feature: jira`

### Webhook

Register a webhook endpoint in Stripe Dashboard:
- **URL:** `https://studionope.nl/api/webhooks/stripe`
- **Events to listen for:** `checkout.session.completed`

## 2. API Endpoints

### POST `/api/checkout/jira`

Creates a Stripe Checkout session and returns the URL.

**Request:**
```json
{
  "email": "buyer@example.com"
}
```

**Response:**
```json
{
  "url": "https://checkout.stripe.com/c/pay/cs_live_..."
}
```

**Implementation:**
```
stripe.checkout.sessions.create({
  mode: 'payment',
  customer_email: email,
  line_items: [{ price: JIRA_PRICE_ID, quantity: 1 }],
  success_url: 'https://studionope.nl/license/success?session_id={CHECKOUT_SESSION_ID}',
  cancel_url: 'https://studionope.nl/license/cancelled',
  metadata: { feature: 'jira' }
})
```

### POST `/api/webhooks/stripe`

Receives Stripe webhook events. On `checkout.session.completed`:

1. Verify webhook signature using `STRIPE_WEBHOOK_SECRET`
2. Extract `customer_email` and `metadata.feature` from the session
3. Generate a license key: `NOPE-XXXX-XXXX-XXXX` (4 groups of 4 alphanumeric chars, uppercase)
4. Store in database:
   ```
   {
     key: "NOPE-A1B2-C3D4-E5F6",
     email: "buyer@example.com",
     feature: "jira",
     stripeSessionId: "cs_live_...",
     createdAt: "2026-04-08T12:00:00Z",
     valid: true
   }
   ```
5. Send confirmation email to buyer with the license key (or rely on success page)

### POST `/api/validate-license`

Called by the Chrome extension to validate a license key.

**Request:**
```json
{
  "key": "NOPE-A1B2-C3D4-E5F6"
}
```

**Response (valid):**
```json
{
  "valid": true,
  "feature": "jira"
}
```

**Response (invalid):**
```json
{
  "valid": false
}
```

**Implementation:**
- Look up key in database
- Return `valid: true` only if key exists and `valid` is `true`
- No rate limiting needed for v1, but consider adding later if abuse occurs

### GET `/api/extension-config`

Public endpoint the extension calls on first install to get URLs (so nothing is hardcoded in the open-source repo).

**Response:**
```json
{
  "checkoutUrl": "https://studionope.nl/api/checkout/jira",
  "validateUrl": "https://studionope.nl/api/validate-license"
}
```

## 3. Success Page

**URL:** `https://studionope.nl/license/success?session_id={CHECKOUT_SESSION_ID}`

This page:
1. Calls Stripe API to retrieve the session by `session_id`
2. Looks up the generated license key by `stripeSessionId` in the database
3. Displays the key prominently with a "Copy" button
4. Shows instructions: "Paste this key in the Visual Issue Reporter extension under Settings → JIRA → Enter license key"
5. Also sends the key via email as a backup

### Cancelled Page

**URL:** `https://studionope.nl/license/cancelled`

Simple page: "Payment cancelled. You can try again from the extension."

## 4. Database Schema

Single table/collection — `licenses`:

| Field | Type | Description |
|-------|------|-------------|
| `key` | string (unique, indexed) | License key `NOPE-XXXX-XXXX-XXXX` |
| `email` | string | Buyer's email |
| `feature` | string | `"jira"` (extensible for future features) |
| `stripeSessionId` | string | Stripe Checkout session ID |
| `stripeCustomerId` | string | Stripe customer ID (for refunds) |
| `createdAt` | datetime | When the license was created |
| `valid` | boolean | `true` by default, set to `false` to revoke |

Use whatever database your site already uses (Postgres, Supabase, Planetscale, MongoDB, etc.).

## 5. License Key Format

Format: `NOPE-XXXX-XXXX-XXXX`

- Prefix `NOPE-` for brand recognition and easy identification
- 3 groups of 4 alphanumeric characters (uppercase A-Z, 0-9)
- Excludes ambiguous characters: `0/O`, `1/I/L` → use only `A-H, J-K, M-N, P-Z, 2-9`
- Generated server-side using cryptographically random bytes
- Example: `NOPE-K7MR-4BZN-9HXW`

## 6. Revocation

To revoke a license (refund, abuse):
1. Set `valid: false` in the database
2. Next time the extension re-validates (on startup or periodically), it will get `valid: false`
3. Extension disables JIRA feature and shows "License expired — contact support"

## 7. Security

- **Webhook signature verification** — always verify Stripe signatures to prevent fake events
- **HTTPS only** — all endpoints over TLS
- **No secrets in the extension repo** — extension only knows the public config endpoint URL
- **Key generation** — use `crypto.randomBytes()` or equivalent, never predictable patterns
- **CORS** — `/api/validate-license` and `/api/extension-config` need to allow requests from the Chrome extension origin (`chrome-extension://...`). Use `Access-Control-Allow-Origin: *` or specifically allow Chrome extension origins.

## 8. Environment Variables (for studionope.nl)

```
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_JIRA_PRICE_ID=price_...
DATABASE_URL=...
```

## 9. Extension ↔ Backend Contract

The Chrome extension only needs to:

1. **On first install / settings load:** `GET /api/extension-config` → cache URLs in `chrome.storage.local`
2. **On "Unlock JIRA" click:** Open `checkoutUrl` in a new tab (passing buyer's email if available)
3. **On license key entry:** `POST /api/validate-license` with `{ key }` → store `jiraLicenseValid` boolean
4. **On extension startup (optional):** Re-validate stored key periodically to catch revocations

That's the full interface. Everything else is internal to the backend.
