// backend/supabase/functions/_shared/send-activation.ts
// Thin composition of email-templates + resend. Not an HTTP endpoint —
// invoked from stripe-webhook, workspace-add-members, admin-grant-lifetime.

import { buildActivationEmail, type EmailContext } from './email-templates.ts';
import { sendEmail } from './resend.ts';

export async function sendActivationEmail(args: {
  email: string;
  key: string;
  context: EmailContext;
}): Promise<string> {
  const payload = buildActivationEmail(args);
  return await sendEmail(payload);
}
