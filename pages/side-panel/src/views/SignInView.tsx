// SignInView.tsx
type Props = { onSignIn: () => void; signingIn: boolean; error?: string };
export const SignInView = ({ onSignIn, signingIn, error }: Props) => (
  <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
    <h1>Sign in to continue</h1>
    <p>Visual Issue Reporter uses your Google account to manage your subscription.</p>
    <button onClick={onSignIn} disabled={signingIn}>
      {signingIn ? 'Signing in…' : 'Continue with Google'}
    </button>
    {error && <p style={{ color: 'crimson' }}>{error}</p>}
  </div>
);
