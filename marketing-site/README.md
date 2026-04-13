# Marketing site — Visual Issue Reporter pricing pages

Content and wiring brief for whoever builds the production pages at `visual-issue-reporter.studionope.nl`. The extension expects three pages at these paths:

- `/pricing` — the buy page
- `/success?session_id={CHECKOUT_SESSION_ID}` — post-checkout confirmation
- `/cancelled` — Stripe cancel redirect

The `.html` files in this folder are minimal, unstyled drop-ins. Use them as a reference implementation — apply your own design system.

---

## Backend endpoint

All three pages talk to one Supabase Edge Function:

```
POST https://hbieoplhrwygajqripla.supabase.co/functions/v1/create-checkout
content-type: application/json

{ "email": "user@example.com", "plan": "monthly" | "annual" }
```

Response:

```json
{ "url": "https://checkout.stripe.com/c/pay/cs_test_..." }
```

Redirect the user to `url`. That's it. Stripe handles the rest.

> **Test vs live mode:** the backend is currently on Stripe test mode. Checkout sessions are `cs_test_...`. When we flip to live, the same endpoint returns `cs_live_...` sessions — no frontend change needed.

---

## `/pricing` — page copy

### Hero

**H1:** Visual Issue Reporter
**Subhead:** Ship better bug reports. Capture annotated screenshots, record screen videos, and open GitHub issues without leaving the tab.

### Pricing

Two plans, side-by-side. Both start with a **7-day free trial** — no charge until day 8.

#### Plan 1 — Monthly

- **Price:** $12.99 / month
- **Billed:** monthly, cancel any time
- **CTA button:** `Start 7-day free trial` → triggers Checkout with `plan: "monthly"`

#### Plan 2 — Annual (recommended)

- **Price:** $9.99 / month (billed $119.88 annually)
- **Save badge:** "Save 23%"
- **CTA button:** `Start 7-day free trial` → triggers Checkout with `plan: "annual"`

Both plans include:

- Unlimited issue reports to GitHub
- Annotated screenshots + screen recordings with mic narration
- Browser + Shopify metadata auto-attached
- Use on up to 3 devices per Google account

### Email capture

Above or next to the plan cards, an email input labelled **"Your Google account email"**. Help text: _"We'll send billing updates here. Use the same email you'll sign into the extension with."_

Validation: required, valid email format. The Checkout endpoint requires it.

### FAQ (optional but recommended)

- **What counts as a device?** Each Chrome profile install. You can sign out of a device from the extension's Account settings.
- **Can I change plans later?** Yes — cancel and resubscribe, or contact support to switch.
- **Can I use it on Firefox/Edge?** Chrome-based browsers only for now (Edge, Brave, Arc work; Firefox does not).
- **What happens after the trial?** You're billed automatically unless you cancel. Cancel any time before day 8 and you won't be charged.
- **Do you offer team plans?** Yes — contact us at `support@studionope.nl`. _(Coming soon as a self-serve option.)_

### Buy button wiring

```html
<button data-plan="monthly">Start 7-day free trial</button>
<button data-plan="annual">Start 7-day free trial</button>
<input id="email" type="email" required>

<script>
  const BACKEND = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';
  document.querySelectorAll('button[data-plan]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const email = document.getElementById('email').value.trim();
      if (!email) return alert('Enter your email (use your Google account email)');
      btn.disabled = true;
      try {
        const res = await fetch(`${BACKEND}/create-checkout`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, plan: btn.dataset.plan })
        });
        const { url, error } = await res.json();
        if (error) return alert(error);
        location.href = url;
      } finally {
        btn.disabled = false;
      }
    });
  });
</script>
```

Adapt to your framework (Framer custom code, React, Vue, etc.) — the important parts are the POST body shape and the redirect on `url`.

---

## `/success` — page copy

User lands here after completing Checkout. Stripe appends `?session_id={CHECKOUT_SESSION_ID}` — we don't currently do anything with it, but it's available if you want to show the user their subscription details client-side via Stripe.js later.

### Copy

**H1:** You're in. 🎉
**Body:**
> Your 7-day free trial is active. Open the Visual Issue Reporter extension and sign in with **the same Google account you just used**.
>
> Didn't install the extension yet? [Add it from the Chrome Web Store →](https://chrome.google.com/webstore/detail/visual-issue-reporter/ielbfjojgjecgfkhojnmlcmfgfldjaji)
>
> Questions? Reply to the receipt email or email `support@studionope.nl`.

The Chrome Web Store URL above uses the pinned extension ID. It'll 404 until the extension is actually published — hide the link or swap it for a "How to install" guide until then.

---

## `/cancelled` — page copy

User lands here if they closed Stripe Checkout.

### Copy

**H1:** No charge.
**Body:**
> You can start your 7-day trial any time from the extension or [back on the pricing page →](/pricing).

Simple and reassuring. Don't guilt-trip — some people just wanted to preview the flow.

---

## Styling notes

Our drop-in HTML is intentionally bare. Use your brand system:

- **Colors, typography, spacing:** match studionope.nl. The pricing page should feel like a natural extension of the site, not a third-party Stripe-looking form.
- **Plan cards:** the Annual plan deserves visual weight (larger, badge, slight color treatment). Most traffic should convert to annual.
- **CTA buttons:** big, primary color, clear call-to-action. Avoid "Subscribe" — our copy says "Start 7-day free trial" because it's lower-friction.
- **Trust signals below the fold:** testimonials / case studies / logo row if available.
- **Mobile:** the extension doesn't work on mobile, but people often land on pricing pages from mobile. Still render nicely — a "Desktop Chrome required" note near the CTAs is useful.

---

## Analytics / tracking (optional)

If you want conversion tracking:

- Fire an event on `create-checkout` success (before the redirect).
- Fire a conversion event on `/success` pageview (Stripe also sends one via their pixel — avoid double-counting).
- Use the `session_id` query param on `/success` to deduplicate across sessions.

---

## Contact for backend changes

If the Supabase endpoint URL changes, update the `BACKEND` constant in the buy-button wiring above. All other page content is frontend-only and can be edited freely.

Backend owner: see `docs/paywall.md` in the main repo.
