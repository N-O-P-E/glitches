// Super-admin gate for the Studio N.O.P.E. team. Used to hide client-brand
// themes (Ink / Voltage — internally stored as ask-phill / strix for backward
// compat) and the associated footer branding from everyone who isn't on the
// team. The check is purely client-side today and reads `auth.email` from
// chrome.storage.local; it's a UX gate, not a security boundary.

import { useEffect, useState } from 'react';

// Emails in this allowlist are always treated as super admin, regardless of
// domain. Add team members who use a personal address as their primary
// extension identity.
const SUPER_ADMIN_EMAIL_ALLOWLIST = new Set<string>([
  'basfijnemantelefoon@gmail.com',
  // Add tijsluitse@... here once confirmed.
]);

// Any email on these domains is treated as super admin automatically, so
// onboarding a new teammate doesn't require a code change as long as they
// activate the extension with a team email.
const SUPER_ADMIN_EMAIL_DOMAINS = new Set<string>(['studionope.nl']);

// Theme families that wrap Studio N.O.P.E. client-brand design systems.
// Visible to everyone (labelled "Ink" / "Voltage" — storage still uses the
// legacy ask-phill / strix values). The set is kept around so individual
// surfaces can still gate specific behaviour by family if needed, but theme
// visibility is no longer filtered.
export const GATED_THEME_FAMILIES = new Set<string>(['ask-phill', 'strix']);

export const isSuperAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  if (!lower) return false;
  if (SUPER_ADMIN_EMAIL_ALLOWLIST.has(lower)) return true;
  const atIndex = lower.lastIndexOf('@');
  if (atIndex === -1) return false;
  const domain = lower.slice(atIndex + 1);
  return SUPER_ADMIN_EMAIL_DOMAINS.has(domain);
};

// Reactively track whether the active extension user is a super admin. Reads
// `auth.email` on mount and subscribes to storage changes so sign-out /
// account switch propagates without a reload.
export const useIsSuperAdmin = (): boolean => {
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    chrome.storage.local.get('auth.email', result => {
      setIsSuperAdmin(isSuperAdminEmail(result['auth.email'] as string | undefined));
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ('auth.email' in changes) {
        setIsSuperAdmin(isSuperAdminEmail(changes['auth.email'].newValue as string | undefined));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  return isSuperAdmin;
};

// Sync variant for non-React code (background scripts, helper modules).
// Pass the already-resolved email rather than re-reading storage.
export const isGatedFamily = (family: string): boolean => GATED_THEME_FAMILIES.has(family);
