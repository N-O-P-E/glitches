import { useEffect, useState } from 'react';

const getGreetingParts = (
  email?: string | null,
  firstName?: string | null,
): { phrase: string; name: string | null } => {
  const hour = new Date().getHours();
  const phrase = hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 22 ? 'Evening' : 'Night';
  const rawName = firstName || (email ? email.split('@')[0].split(/[._-]/)[0] : null);
  const name = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : null;
  return { phrase, name };
};

const formatDateline = (): string => {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const day = now.getDate();
  const month = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const year = now.getFullYear();
  return `${weekday} · ${day} ${month} ${year}`;
};

/** Greeting header used at the top of the options page.
 *  Uses the theme's display font + accent color for the name portion
 *  (see `.greeting` / `.greeting-name` rules in packages/shared/lib/themes.css). */
export const GreetingHeader = () => {
  const [email, setEmail] = useState<string | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);

  useEffect(() => {
    chrome.storage.local.get(['auth.entitlementCache', 'firstName'], result => {
      const cache = result['auth.entitlementCache'] as { claims?: { email?: string } } | undefined;
      setEmail(cache?.claims?.email ?? null);
      setFirstName((result.firstName as string | undefined) ?? null);
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('firstName' in changes) setFirstName((changes.firstName.newValue as string | undefined) ?? null);
      if ('auth.entitlementCache' in changes) {
        const next = changes['auth.entitlementCache'].newValue as { claims?: { email?: string } } | undefined;
        setEmail(next?.claims?.email ?? null);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const { phrase, name } = getGreetingParts(email, firstName);

  return (
    <header className="fade-slide-in mb-[var(--nope-space-2xl)]">
      <div className="theme-label" data-dateline={formatDateline()} aria-hidden />
      {/* Font styling is driven entirely by packages/shared/lib/themes.css via
          the `.greeting` / `.greeting-name` selectors so inline styles never
          clobber per-theme weight/size/italic treatment. */}
      <h1 className="greeting text-text-primary">
        <span className="greeting-phrase">
          {phrase}
          {name ? ',' : '.'}
        </span>
        {name && (
          <>
            {' '}
            <span className="greeting-name">{name}.</span>
          </>
        )}
      </h1>
      <p
        className="mt-[var(--nope-space-lg)]"
        style={{ color: 'var(--nope-text-secondary)', fontSize: 14, lineHeight: 1.5 }}>
        Manage your connections, appearance, and preferences.
      </p>
    </header>
  );
};
