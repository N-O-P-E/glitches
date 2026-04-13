# Questions

Questions collected during JIRA integration build. Will review together when done.

---

## SearchableSelect & JIRA UI updates

- The `onOpenSettings('jira')` call in HomeView assumes the SetupView handles `openSection === 'jira'` to auto-expand the JIRA ConnectionCard. Currently the SetupView `openSection` logic only handles `'token'`, `'repos'`, `'autofix'`, and `'theme'`. If you want the "Change" link on the JIRA project row in HomeView to open Settings with JIRA expanded, you'll need to add handling for `openSection === 'jira'` in SetupView's initialization useEffect.

- The SearchableSelect dropdown uses `position: absolute` with `z-index: 100`. If it appears inside a container with `overflow: hidden`, the dropdown could get clipped. The current usages all appear inside containers that use `overflow: visible` when expanded, so this should be fine.

- Keyboard navigation (arrow keys to move through options) is not implemented in SearchableSelect. Currently only Escape (close), Enter (select single match), and typing to filter are supported. This could be a future enhancement.

## Unified Form Redesign (2026-04-08)

- **Success screen with both platforms**: When both GitHub and JIRA are submitted, the success screen currently shows only one "View" link (preferring GitHub). Should we show two separate links when both succeed?

- **Partial failure UX**: If one platform succeeds and the other fails, we currently show the success screen (with the succeeded URL) and log a warning. Should we instead show an explicit partial-success state with a retry option for the failed platform?

- **Branch selector still uses native `<select>`**: The branch selector was not converted to `SearchableSelect` because branches are typically fewer and the skeleton loading overlay covers it. Should this also be converted for consistency?

---

## Paywall build (2026-04-13)

### Verification you haven't done yet

- [ ] Test the Google sign-in flow end-to-end: build, load extension (ID `ielbfjojgjecgfkhojnmlcmfgfldjaji`), open side panel, click "Continue with Google" → confirm consent works and PaywallView renders.
- [ ] Test Stripe Checkout end-to-end with card `4242 4242 4242 4242`: complete trial signup with your Google email → reload side panel → verify entitlement flips from `none` → `trialing` → main UI renders.
- [ ] Test device cap: install on 4 different Chrome profiles with the same Google account → confirm the 4th profile gets `device_limit_exceeded`. Use Settings → Account → Remove Device (Task 23) on a profile to regain access.
- [ ] Verify Stripe webhook is actually writing rows to `public.subscriptions` — after real Checkout completes, `SELECT * FROM subscriptions` should show a row. Task 15 deployed but a real end-to-end write wasn't verified with a customer flow.
- [ ] Mint a license key via `backend/scripts/mint-keys.ts` (Task 20) and redeem it from a fresh extension install.

### Deployment decisions

- [ ] **Marketing site:** the 3 HTML files in `marketing-site/` (pricing, success, cancelled) need to be deployed at `visual-issue-reporter.studionope.nl`. Framer/static host/WordPress? Pricing buttons already hit the live create-checkout endpoint.
- [ ] **When to flip from Stripe test mode to live:** currently everything uses `sk_test_...`. When you want real customers, re-run Task 12 with live-mode API key → create live product + prices + webhook → update Supabase secrets (same env var names). No code changes needed.

### Things I punted on (explicitly out of scope for this phase)

- **Team plan** ($49.99 annual / $64.99 monthly base + $9.99 per seat over 5). Separate plan doc needed.
- **Stripe Customer Portal** — self-serve billing management. Not built. Users who want to cancel or update card will email you until this lands.
- **Device inactivity auto-prune** (remove devices idle > 30 days). Not built. Add when device table noise becomes a problem.

### Minor things worth a second look

- `useEntitlement` stores the JWT in `chrome.storage.local` — cleartext bearer token. Low risk (only grants entitlement reads, 24h expiry) but noting.
- The `key` field in `chrome-extension/manifest.ts` is a committed pubkey. Extension ID `ielbfjojgjecgfkhojnmlcmfgfldjaji` is now locked — good for prod but means you can never rotate the keypair without migrating every user's license mapping. Standard practice, just noting it's one-way.
- `marketing-site/pricing.html` and `pages/side-panel/src/lib/backendClient.ts` both hardcode the Supabase project ref `hbieoplhrwygajqripla`. If we move the backend, grep for that ref.
- Sign-in hook uses `chrome.identity.getAuthToken` — Chrome-only. For Edge/Firefox/Brave later, fall back to `chrome.identity.launchWebAuthFlow`.

### Migration numbering deviation

Plan: `0001_accounts`, `0002_subscriptions`, `0003_devices`.
Actual: `0001_accounts`, `0002_devices`, `0003_subscriptions`.
Reason: devices was applied to remote before subscriptions existed, so renaming would break Supabase migration state. Functional difference: none.

### Tomorrow

1. Build, load, verify sign-in + paywall + checkout flow.
2. Deploy marketing pages somewhere reachable at `visual-issue-reporter.studionope.nl`.
3. Walk the Task 25 E2E checklist (in the plan).
4. Decide timeline for flipping to live Stripe mode.
5. Scope the Team plan spec.
