# Roadmap

Tracking cross-cutting improvements that aren't urgent enough for a dedicated spec but shouldn't get lost.

## Security hardening (post-launch)

- **Dual-secret JWT rotation.** Today `ENTITLEMENT_JWT_SECRET` is a single value — rotating it forces every user to re-activate within 24h. Switch to a dual-secret pattern (`..._CURRENT` signs, either `..._CURRENT` or `..._PREVIOUS` verifies) so the next rotation is a zero-downtime deploy. Implementation sketch: update `_shared/jwt.ts` to accept an array of verify keys + a single sign key; add a rotation runbook. Driver for doing this: (a) a known compromise, or (b) crossing ~10k MAU where forced re-activation is painful. See security audit follow-up Q1 in [superpowers/specs/2026-04-23-auth-switch-design.md](superpowers/specs/2026-04-23-auth-switch-design.md).
- **Force-refresh on sensitive actions.** Read-only side-panel rendering uses the 24h cached entitlement. If a `license_keys.revoked_at` is flipped mid-session, the extension keeps working locally until cache expiry. Mutating admin actions already hit fresh DB checks (fixes H1/H2 from the 2026-04-23 audit), but if we ever want sub-hour revocation for paywall-critical operations (e.g., tool activation) we'd add a lightweight `/check` ping that the extension calls before entering a billable flow.
- **Consider 15-minute JWT TTL** (vs current 24h) backed by a refresh-token style handshake against `/activate`. Tightens revocation without per-action roundtrips. Same scale trigger as dual-secret.

## Auth-switch follow-ups (one week post-merge)

- `supabase functions delete entitlement redeem-key workspace-invite accept-invite revoke-invite list-workspace-invites` — grace-window cleanup.
- Fix the `@extension/content-script` pre-existing TS error (`GET_HTML_SNIPPET` vs `GET_BROWSER_METADATA` at `pages/content/src/matches/all/index.ts:95`). Unrelated to the auth switch but hides in the type-check output.

## Nice-to-have

- Auto-expire pending workspace invites after N days (spec hinted at 14). Saves admin from manually revoking stuck seats.
- Self-serve lifetime-deal checkout: a Stripe `mode=payment` product that routes through the existing `stripe-webhook` one-time-payment branch (already scaffolded; just needs a new price id + enabling the Enterprise-style CTA).
