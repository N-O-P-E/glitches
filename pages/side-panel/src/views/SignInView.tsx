type Props = { onSignIn: () => void; signingIn: boolean; error?: string };

export const SignInView = ({ onSignIn, signingIn, error }: Props) => (
  <section className="sidepanel-empty-state">
    <div className="sidepanel-empty-state-icon-wrap">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 11.75C13.7949 11.75 15.25 10.2949 15.25 8.5C15.25 6.70507 13.7949 5.25 12 5.25C10.2051 5.25 8.75 6.70507 8.75 8.5C8.75 10.2949 10.2051 11.75 12 11.75Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5.75 19.25C5.75 15.7982 8.54822 13 12 13C15.4518 13 18.25 15.7982 18.25 19.25"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
    <h2 className="sidepanel-empty-state-title">Sign in to continue</h2>
    <p className="sidepanel-empty-state-text">Glitches uses your Google account to manage your subscription.</p>
    <button
      onClick={onSignIn}
      disabled={signingIn}
      className="sidepanel-empty-state-btn"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M21.6 12.227c0-.68-.06-1.333-.174-1.96H12v3.708h5.377a4.594 4.594 0 0 1-1.995 3.015v2.508h3.228c1.89-1.74 2.99-4.302 2.99-7.27z"
        />
        <path
          fill="#34A853"
          d="M12 22c2.7 0 4.965-.895 6.62-2.422l-3.228-2.508c-.896.6-2.04.95-3.392.95-2.605 0-4.81-1.76-5.598-4.125H3.07v2.59A10 10 0 0 0 12 22z"
        />
        <path fill="#FBBC05" d="M6.402 13.895a5.98 5.98 0 0 1 0-3.79V7.515H3.07a10 10 0 0 0 0 8.97l3.332-2.59z" />
        <path
          fill="#EA4335"
          d="M12 5.98c1.47 0 2.79.505 3.827 1.495l2.86-2.86C16.96 2.99 14.697 2 12 2 8.09 2 4.72 4.25 3.07 7.515l3.332 2.59C7.19 7.74 9.395 5.98 12 5.98z"
        />
      </svg>
      {signingIn ? 'Signing in…' : 'Continue with Google'}
    </button>
    {error && (
      <p
        style={{
          marginTop: 12,
          color: 'var(--nope-accent-red)',
          fontSize: 12,
          maxWidth: 260,
          textAlign: 'center',
        }}>
        {error}
      </p>
    )}
  </section>
);
