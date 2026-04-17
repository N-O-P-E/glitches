import { DotGridBackground } from '@extension/ui';
import { useEffect, useState } from 'react';

const BACKEND = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';

type Cadence = 'monthly' | 'annual';
type PlanId = 'personal' | 'agency';
type CheckoutPlan = 'monthly' | 'annual' | 'agency-monthly' | 'agency-annual';

interface PlanCopy {
  id: PlanId;
  name: string;
  tagline: string;
  pricing: Record<Cadence, { price: string; cadence: string; billed: string }>;
  features: string[];
  cta: string;
  highlight?: string;
}

const PLANS: PlanCopy[] = [
  {
    id: 'personal',
    name: 'Personal',
    tagline: 'For solo reporters and small projects.',
    pricing: {
      monthly: { price: '$12.99', cadence: '/month', billed: 'Billed monthly' },
      annual: { price: '$9.99', cadence: '/month', billed: '$119.88 billed yearly' },
    },
    features: ['7-day free trial', 'Use on up to 3 devices', 'GitHub, Jira & Productive', 'Cancel anytime'],
    cta: 'Start 7-day free trial',
  },
  {
    id: 'agency',
    name: 'Agency',
    tagline: 'For teams shipping client work together.',
    pricing: {
      monthly: { price: '$49.99', cadence: '/month', billed: 'Billed monthly · 10 seats included' },
      annual: { price: '$39.99', cadence: '/month', billed: '$479.88 billed yearly · 10 seats included' },
    },
    features: [
      '7-day free trial',
      'Up to 10 team members',
      'Shared workspace + invite links',
      'Client-facing role (Jira-only)',
      'Cancel anytime',
    ],
    cta: 'Start 7-day free trial',
    highlight: 'Most popular',
  },
];

const toCheckoutPlan = (id: PlanId, cadence: Cadence): CheckoutPlan =>
  id === 'agency' ? (`agency-${cadence}` as CheckoutPlan) : (cadence as CheckoutPlan);

const PricingApp = () => {
  const [email, setEmail] = useState<string | null>(null);
  const [cadence, setCadence] = useState<Cadence>('annual');
  const [pending, setPending] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Email is shown for confirmation only — the backend re-derives it from
    // the verified access token, so we read it straight from storage.
    chrome.storage.local.get('auth.cachedEmail', result => {
      const cached = result['auth.cachedEmail'] as string | undefined;
      if (cached) setEmail(cached);
    });
  }, []);

  const handleCheckout = async (plan: PlanId) => {
    setError(null);
    setPending(plan);
    try {
      // Fetch the current access token from the background worker. The
      // backend will reject `create-checkout` calls without a verified
      // token, so `customer_email` is always the real signed-in identity
      // — an attacker can't start a session impersonating anyone else.
      const tokenRes = await new Promise<{ success: boolean; accessToken?: string; error?: string }>(resolve => {
        chrome.runtime.sendMessage({ type: 'GOOGLE_SIGN_IN', interactive: false }, resolve);
      });
      if (!tokenRes?.success || !tokenRes.accessToken) {
        setError('Open the extension side panel and sign in with Google first.');
        setPending(null);
        return;
      }

      const res = await fetch(`${BACKEND}/create-checkout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          googleAccessToken: tokenRes.accessToken,
          plan: toCheckoutPlan(plan, cadence),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error ?? 'Could not start checkout. Please try again.');
        setPending(null);
        return;
      }
      window.location.href = body.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
      setPending(null);
    }
  };

  return (
    <div className="relative min-h-screen" style={{ background: 'var(--nope-bg)', color: 'var(--nope-text-primary)' }}>
      <DotGridBackground />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, var(--nope-bg) 0%, rgba(0,0,0,0) 160px)',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      <div className="relative" style={{ maxWidth: 960, margin: '0 auto', padding: '64px 24px 120px', zIndex: 2 }}>
        <header style={{ textAlign: 'center', marginBottom: 40 }}>
          <p
            style={{
              fontSize: 12,
              letterSpacing: 2,
              textTransform: 'uppercase',
              color: 'var(--nope-text-tertiary)',
              margin: '0 0 12px',
            }}>
            Glitches
          </p>
          <h1
            style={{
              fontFamily: "'Instrument Serif', serif",
              fontSize: 48,
              fontWeight: 500,
              lineHeight: 1.1,
              margin: '0 0 12px',
              letterSpacing: '-0.02em',
            }}>
            Choose your plan
          </h1>
          <p
            style={{
              fontSize: 14,
              color: 'var(--nope-text-secondary)',
              margin: 0,
              maxWidth: 440,
              marginInline: 'auto',
            }}>
            Start with a 7-day free trial. Cancel anytime.
          </p>
          {email && (
            <p style={{ marginTop: 16, fontSize: 12, color: 'var(--nope-text-tertiary)' }}>
              Signed in as <strong style={{ color: 'var(--nope-text-primary)' }}>{email}</strong>
            </p>
          )}
        </header>

        {/* Billing toggle */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 32 }}>
          <div
            role="tablist"
            aria-label="Billing cadence"
            style={{
              display: 'inline-flex',
              padding: 4,
              borderRadius: 999,
              background: 'var(--nope-input-bg)',
              border: '1px solid var(--nope-input-border)',
              gap: 4,
            }}>
            {(['monthly', 'annual'] as const).map(option => {
              const active = option === cadence;
              return (
                <button
                  key={option}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCadence(option)}
                  style={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 18px',
                    border: 'none',
                    borderRadius: 999,
                    background: active ? 'var(--nope-text-primary)' : 'transparent',
                    color: active ? 'var(--nope-bg)' : 'var(--nope-text-secondary)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'background 160ms, color 160ms',
                  }}>
                  {option === 'monthly' ? 'Monthly' : 'Annual'}
                  {option === 'annual' && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: '2px 6px',
                        borderRadius: 999,
                        background: active ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)',
                        color: active ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
                        letterSpacing: 0.4,
                      }}>
                      SAVE 20%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Plan cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 16,
            marginBottom: 32,
          }}>
          {PLANS.map(plan => {
            const price = plan.pricing[cadence];
            const isFeatured = plan.id === 'agency';
            const isPending = pending === plan.id;
            return (
              <article
                key={plan.id}
                style={{
                  position: 'relative',
                  padding: 32,
                  borderRadius: 16,
                  background: 'var(--nope-input-bg)',
                  border: isFeatured ? '1px solid var(--nope-text-primary)' : '1px solid var(--nope-input-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 20,
                }}>
                {plan.highlight && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -10,
                      right: 20,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: 'var(--nope-text-primary)',
                      color: 'var(--nope-bg)',
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: 0.5,
                      textTransform: 'uppercase',
                    }}>
                    {plan.highlight}
                  </span>
                )}

                <div>
                  <h2
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      margin: '0 0 4px',
                      color: 'var(--nope-text-secondary)',
                      letterSpacing: 0.5,
                      textTransform: 'uppercase',
                    }}>
                    {plan.name}
                  </h2>
                  <p
                    style={{
                      margin: '0 0 16px',
                      fontSize: 13,
                      color: 'var(--nope-text-tertiary)',
                    }}>
                    {plan.tagline}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                    <span
                      style={{
                        fontFamily: "'Instrument Serif', serif",
                        fontSize: 44,
                        fontWeight: 500,
                        lineHeight: 1,
                        letterSpacing: '-0.02em',
                      }}>
                      {price.price}
                    </span>
                    <span style={{ fontSize: 14, color: 'var(--nope-text-tertiary)' }}>{price.cadence}</span>
                  </div>
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: 12,
                      color: 'var(--nope-text-tertiary)',
                    }}>
                    {price.billed}
                  </p>
                </div>

                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
                  {plan.features.map(feature => (
                    <li
                      key={feature}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontSize: 13,
                        color: 'var(--nope-text-secondary)',
                      }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                        <path
                          d="M5.75 12.75L9.25 16.25L18.25 7.75"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {feature}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleCheckout(plan.id)}
                  disabled={pending !== null}
                  style={{
                    marginTop: 'auto',
                    height: 44,
                    padding: '0 20px',
                    border: 'none',
                    borderRadius: 'var(--nope-radius-md)',
                    background: isFeatured ? 'var(--nope-text-primary)' : 'transparent',
                    color: isFeatured ? 'var(--nope-bg)' : 'var(--nope-text-primary)',
                    outline: isFeatured ? 'none' : '1px solid var(--nope-input-border)',
                    outlineOffset: -1,
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: pending !== null ? 'not-allowed' : 'pointer',
                    opacity: pending !== null && !isPending ? 0.5 : 1,
                    transition: 'opacity 160ms, background 160ms',
                  }}>
                  {isPending ? 'Opening checkout…' : plan.cta}
                </button>
              </article>
            );
          })}
        </div>

        {error && (
          <p
            style={{
              textAlign: 'center',
              color: 'var(--nope-accent-red)',
              fontSize: 13,
              margin: '0 0 24px',
            }}>
            {error}
          </p>
        )}

        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--nope-text-tertiary)', margin: 0 }}>
          Payments are processed securely by Stripe. You won't be charged until your trial ends.
        </p>
      </div>

      <footer
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          textAlign: 'center',
          padding: '14px 20px',
          fontFamily: "'Instrument Serif', serif",
          fontSize: 18,
          fontWeight: 600,
          color: 'var(--brand-footer-text)',
          background: 'var(--brand-footer-bg)',
          zIndex: 3,
        }}>
        <a
          href="https://studionope.nl"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'inherit', textDecoration: 'none' }}>
          Built by <strong>Studio N.O.P.E.</strong>
        </a>
      </footer>
    </div>
  );
};

export default PricingApp;
