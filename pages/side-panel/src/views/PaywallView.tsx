import { useState } from 'react';

type Props = {
  email: string;
  onRedeemKey: () => void;
  onSignOut: () => void;
  onRefresh: () => Promise<void>;
};

export const PaywallView = ({ email, onRedeemKey, onSignOut, onRefresh }: Props) => {
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };
  const openPricing = () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL(`pricing/index.html?email=${encodeURIComponent(email)}`),
    });
  };

  return (
    <section className="sidepanel-empty-state">
      <div className="sidepanel-empty-state-icon-wrap">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 3.75L13.5 10.5L20.25 12L13.5 13.5L12 20.25L10.5 13.5L3.75 12L10.5 10.5L12 3.75Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h2 className="sidepanel-empty-state-title">Start your 7-day free trial</h2>
      <p className="sidepanel-empty-state-text">
        Signed in as <strong style={{ color: 'var(--nope-text-primary)' }}>{email}</strong>. Subscribe once, use on up
        to 3 devices.
      </p>
      <button
        onClick={openPricing}
        className="sidepanel-empty-state-btn"
        style={{ display: 'inline-flex', alignItems: 'center' }}>
        Choose a plan →
      </button>
      <button
        onClick={handleRefresh}
        disabled={refreshing}
        className="sidepanel-empty-state-btn"
        style={{ marginTop: 12, opacity: refreshing ? 0.6 : 1, cursor: refreshing ? 'default' : 'pointer' }}>
        {refreshing ? 'Checking…' : 'Already subscribed? Refresh'}
      </button>
      <button
        onClick={onRedeemKey}
        style={{
          marginTop: 4,
          background: 'transparent',
          border: 'none',
          color: 'var(--nope-text-tertiary)',
          fontSize: 12,
          cursor: 'pointer',
          textDecoration: 'underline',
        }}>
        I have a license key
      </button>
      <button
        onClick={onSignOut}
        style={{
          marginTop: 4,
          background: 'transparent',
          border: 'none',
          color: 'var(--nope-text-tertiary)',
          fontSize: 12,
          cursor: 'pointer',
          textDecoration: 'underline',
        }}>
        Use a different account
      </button>
    </section>
  );
};
