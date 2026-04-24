# Questions

Questions collected during the current build. Review tomorrow and clear when resolved.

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

- [ ] **Marketing site:** the 3 HTML files in `marketing-site/` (pricing, success, cancelled) need to be deployed at `glitches.studionope.nl`. Framer/static host/WordPress? Pricing buttons already hit the live create-checkout endpoint.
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
2. Deploy marketing pages somewhere reachable at `glitches.studionope.nl`.
3. Walk the Task 25 E2E checklist (in the plan).
4. Decide timeline for flipping to live Stripe mode.
5. Scope the Team plan spec.

---

# B2B Workspaces — open questions (2026-04-16)

Questions that came up during the backend implementation on
`feature/b2b-workspaces`. Not blockers — build continued with sensible
defaults; flag these for product / infra decisions before shipping.

## B2B-1. Agency plan — how do we detect it from a Stripe subscription?

`subscriptions.price_id` is the only field distinguishing plans. Right now
`create-workspace` accepts any trialing/active subscription as "agency", and
`stripe-webhook` propagates status updates to any workspace owned by the same
email regardless of which subscription changed.

**Needed:**
- Stripe: new Agency product + price (separate from personal plan price IDs).
- Env var `STRIPE_AGENCY_PRICE_ID` in the Supabase functions env.
- `create-workspace`: require `sub.price_id === STRIPE_AGENCY_PRICE_ID`.
- `stripe-webhook`: only update `workspaces` when the subscription's price matches.

**Also TBD:** actual price ($49/mo flat? seat-based?), bundled seat count
(migration defaults `seat_limit=10`), trial length (same 7 days as personal?).

## B2B-2. Seat-limit race in `accept-invite`

Two concurrent accepts could both pass the count check and both insert,
exceeding `seat_limit` by 1. Mitigations (pick one before real volume):
- Postgres trigger to block insert atomically
- Serializable transaction
- Accept 1-off overshoot (chosen for now)

## B2B-3. Extension ID conflict between branches

- `feature/jira-integration` pinned key → ID `edkooloobgaelgndnlgmonhgpgpcfepa`
- `feat/paywall` (this branch's base) pinned a different key → `ielbfjojgjecgfkhojnmlcmfgfldjaji`

On merge, paywall's ID should win (it's the one Google OAuth/Stripe already
know). **Action:** after merging, update Atlassian OAuth callback URL from
`edkooloob...chromiumapp.org/` → `ielbfjojg...chromiumapp.org/`.

## B2B-4. RLS vs Edge-Function-only auth

Existing pattern uses service-role client + Edge Functions for all auth — no
RLS. I matched that for new workspace tables. If the anon key is ever exposed
to a non-extension client, there's no DB-level backstop. Consider adding RLS
before such exposure.

## B2B-5. Invite email normalization

`normalizeEmails()` lowercases, trims, validates `@`. Does NOT handle IDN
Unicode domains, Gmail `+` aliases, or dot quirks. `alice+test@gmail.com`
redeeming an invite sent to `alice@gmail.com` will fail allowlist check.
Strict exact-match after lowercase for now.

## B2B-6. Hard-purge cron for soft-deleted workspaces

Spec calls for 30-day hard purge via cron. Not built. Manual cleanup for now.

## B2B-7. Multi-site Atlassian accounts

When admin does OAuth, `accessible-resources` may return multiple sites.
The existing jira-oauth helper auto-picks `resources[0]`. For workspace
setup the admin should explicitly pick. Not handled in this branch.

## B2B-8. Stripe checkout → extension handoff

After Stripe Checkout success, there's no hard link guiding the admin back
into the extension. Assumed flow: on next entitlement fetch after install,
the extension detects `plan=agency` + no workspace and routes to first-run
setup. Needs a matching "Install extension" CTA on the Stripe success page
(marketing-site change, not in this branch).

## B2B-9. Ownership transfer doesn't transfer billing

Intentional per spec. But if the original owner cancels their Stripe
subscription after transferring, the workspace becomes orphaned. Dashboard
UX should warn about this. Comment added in `transfer-ownership/index.ts`.

## B2B-10. Marketing `/invite` landing page

Required per spec §8.5 but not built here. Needs work on the
`marketing-site/` tree (originates on `feat/paywall`):
- Static page at `/invite` that reads `?token=`
- Uses `chrome.runtime.sendMessage` with `externally_connectable` to push
  the token to the extension if installed
- Chrome Web Store CTA if not installed (stash token in `localStorage`)

## B2B-11. `externally_connectable` manifest entry

Needs adding to `chrome-extension/manifest.ts`:

```json
"externally_connectable": {
  "matches": ["https://glitches.studionope.nl/*"]
}
```

Not added yet (no UI work on this branch).

## B2B-12. Admin dashboard route (`pages/admin/`)

Not built here. Requires new Vite page package mirroring `pages/options/`,
workspace turbo wiring, and the five card sections defined in spec §8.1.

## B2B-13. Side-panel role gating

Not built here. Requires:
- Reading `workspace_role` + `workspace_cloud_id` + `assigned_jira_project_*`
  from cached entitlement JWT
- Filtering Connectors to Jira-only for `role=client`
- Hiding repo selector in create-issue form for `role=client`
- Pre-filling cloudId for `role=employee` on first Jira OAuth
- Invite activation handoff from marketing site

---

# B2B Workspaces — UI batch (2026-04-16 evening)

Follow-up to the backend work: admin dashboard, marketing /invite page,
side-panel role gating, externally_connectable. Everything typechecks and
builds; remaining items below are product/integration questions.

## B2B-14. Jira OAuth code is on a different branch

The `START_JIRA_OAUTH` message that both `FirstRunSetup` and `JiraSection`
send to the background is handled by `jira-oauth.ts` — which lives on
`feature/jira-integration`, not here. **Merging is required** before the
admin dashboard's "Sign in with Atlassian" button works end-to-end.

Fix path when merging:
- Take paywall's pinned extension `key` (ID `ielbfjojgjecgfkhojnmlcmfgfldjaji`)
- Update the Atlassian OAuth app's callback URL to
  `https://ielbfjojgjecgfkhojnmlcmfgfldjaji.chromiumapp.org/`
- Register the jira-oauth message handlers in `background/index.ts`
  (the handler imports already exist on the jira-integration branch)

## B2B-15. HomeView role-gating is minimal

I hid GitHub Token / Repositories / Auto-fix settings rows for `role=client`.
I did NOT hide:
- `<RepoSelector>` at the top of the home view
- The Page Issues card (still queries GitHub for clients — will return empty)
- The Create Issue flow (still tries to create GitHub issues)
- Toolbar activation paths

Minimum viable but not product-complete. A proper pass should route `role=client`
through a Jira-only create-issue flow: pre-fill the assigned project, skip
the repo picker, call a Jira-create endpoint instead of GitHub. Out of scope
for this session.

## B2B-16. Side-panel create-issue flow needs Jira-only branch

The existing `CreateIssueView` posts to `CREATE_ISSUE` (GitHub) unconditionally.
For `role=client`, it should:
- Bypass the repo selector entirely
- Use `CREATE_JIRA_ISSUE` with `assigned_jira_project_key` from claims
- Surface the workspace's `siteName` as a read-only destination label

Biggest remaining UX gap — file in a follow-up.

## B2B-17. Entitlement doesn't auto-refresh after invite activation

`workspace.ts:activateInvite` wipes the cached entitlement JWT on success,
which forces the next paywall check to refetch. But the side panel won't
*immediately* re-render with B2B claims — the user needs to close/reopen
the panel (or wait for the next `useEntitlement` effect cycle).

Smoother UX: broadcast a runtime message after activation; the side panel
listens and calls `refresh()` on the entitlement hook. Not built.

## B2B-18. Admin dashboard has no dev deep-link for testing

To test without going through the full Stripe → sign-in → create-workspace
flow, you'd need a seed script. Currently: no fixtures. Options:
- A `backend/scripts/seed-workspace.ts` script (mirror `mint-keys.ts`)
  that takes `--owner-email X --name Y --cloud-id Z` and inserts rows
- Temporary `DEV_ADMIN_EMAIL` env var in Supabase that auto-promotes
- Manual SQL inserts via the Supabase Studio

Recommend script-based; fits the existing `mint-keys` pattern.

## B2B-19. Extension ID in marketing/invite.html is hard-coded

`marketing-site/invite.html` has `const EXTENSION_ID = 'ielbfjojgje...'`.
If the Chrome Web Store ever reissues the ID, or if a dev's unpacked
install gets served the production HTML, the handoff silently fails.
Swap for a build-time injection once marketing-site gets a build step.

## B2B-20. No entitlement revalidation on role change

If an admin demotes an employee to client, the affected user's cached JWT
still says `role=employee` for up to 24h. They'll file issues as an
employee until the cache expires.

Mitigations (pick later):
- Server-side JWT revocation list (adds a DB round-trip)
- Shorter TTL for B2B members (e.g. 1h instead of 24h)
- Force refresh on specific storage events
- Broadcast refresh via chrome.runtime message when the admin updates
  something; only works if the affected user has the extension open

## B2B-21. Admin dashboard needs a "loading projects…" fallback on reconnect

`InvitesSection` loads Jira project list from the admin's local Jira OAuth
token. If the admin hasn't OAuthed to Jira yet (fresh session), the
"Project" dropdown shows "Loading projects…" forever. Need to either:
- Redirect admin to re-OAuth in that case
- Show a clearer error ("Sign in to Atlassian first")

Not fatal but rough edge.

## B2B-22. Marketing /invite page served from where?

The invite URL `glitches.studionope.nl/invite?token=...` is
hard-coded in `workspace-invite/index.ts` and `list-workspace-invites/index.ts`.
Need to deploy `marketing-site/invite.html` to that path. Currently
`marketing-site/` has `pricing.html`, `success.html`, `cancelled.html`, and
now `invite.html` but no server-side rewrite rule mapping `/invite` → `/invite.html`.
Hosting platform (Vercel/Netlify/etc.) will need a rewrite rule, or rename
the file to `invite/index.html`.

---

# Welcome-flow v2 — open questions (2026-04-24)

Parked during the welcome-flow v2 brainstorm. Revisit after the
implementation lands.

## WFv2-1. Productive as a workspace-level connector

Current state: `workspace_integrations` table is Jira-shaped (`cloud_id`,
`site_name`, `site_url`) and `START_JIRA_OAUTH` is the only workspace-level
OAuth flow. Productive only works at the solo/personal level today.

User ask: workspace plans should be able to pick **Productive** as their
team's issue tracker, not just Jira.

Needed:
- Schema — provider-tagged column (`provider: 'jira' | 'productive'`) or
  parallel table. Productive has no OAuth product like Atlassian — it's
  an API-token + organization ID model.
- Workspace-setup UI — two-way choice (Jira vs Productive) before the
  provider-specific form.
- Entitlement claims — `workspace_integration_provider` in JWT so the
  side panel knows which API to post issues to.
- Workspace-member (`role=employee`) side-panel behavior — read the
  provider claim, route create-issue accordingly.

Not in the welcome-flow v2 implementation pass. Park until it ships.

## WFv2-2. Pin-extension nudge lifecycle

Implementing as always-visible inline section on the connectors step
(Chrome-style "click pushpin to pin" illustration). Not yet decided
whether it should be dismissible (`chrome.storage.local.pinNudgeDismissed`)
or persist for the entire onboarding duration. Default for now: always
visible on connectors step.

## WFv2-3. Theme picker on activate vs. name-theme step

Decided: footer paintbrush cycles theme families on the welcome / activate /
workspace-setup pages. The full inline theme grid (6 cards + hide-branding
toggle) lives on the new `NameThemeStep` inside onboarding. Confirm this
matches intent — the user's phrasing left room to also put the inline
grid on the activate entry.

## WFv2-4. `firstName` cross-activation behavior

On activation under a different email, current code wipes
`onboardingCompleted` (so the tour re-runs) but NOT `firstName`. Minor
greeting leak across accounts. Low priority.

## WFv2-5. Auto-fix depth inside combined ConnectStep

The full `AutoFixCard` has repo-scanning, workflow YAML copy, per-repo
status checks — too heavy for onboarding. Rendering a slim version
inside the GitHub section: Anthropic API key field + short explainer +
"configure in Settings" link. Full experience stays in Settings.

## WFv2-6. DRY the duplicated Footer / DotGridBackground / theme-apply

Three Footer implementations now (options, admin, and +4 new pages).
DotGridBackground duplicated in options and onboarding. Theme-apply
logic repeated in every top-level page. All of it belongs in
`packages/ui` — deferred because it's a cross-workspace refactor (Vite
content paths, tailwind configs). Logged as a one-afternoon follow-up.

## WFv2-7. Admin `FirstRunSetup` vs. `pages/workspace-setup`

`pages/admin/src/FirstRunSetup.tsx` already handles the owner first-run
case in the admin page. `pages/workspace-setup` now becomes the
pre-onboarding surface for owners with the full welcome-flow v2 visual.
They share the "workspace name + Jira OAuth" form — I'm extracting the
shared logic into a single component consumed by both. Both surfaces
stay; the duplication resolves via shared form.

## WFv2-8. Workspace employees' Jira tile on connectors step

Decided: hidden for `workspace_role === 'employee'` (their workspace
Jira is preconfigured). Owners/solo users see the Jira tile with
"personal-only token" copy on the inline form. Double-check the copy
reads right before ship.

