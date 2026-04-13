// PaywallView.tsx
type Props = { email: string; onRedeemKey: () => void };
export const PaywallView = ({ email, onRedeemKey }: Props) => {
  const checkout = 'https://visual-issue-reporter.studionope.nl/pricing';
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1>Start your 7-day free trial</h1>
      <p>Signed in as {email}. Subscribe once, use on up to 3 devices.</p>
      <a href={`${checkout}?email=${encodeURIComponent(email)}`} target="_blank" rel="noreferrer">
        <button>Choose a plan →</button>
      </a>
      <button onClick={onRedeemKey}>I have a license key</button>
    </div>
  );
};
