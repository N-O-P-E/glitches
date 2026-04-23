// backend/supabase/functions/_shared/email-templates.ts
// Three email templates: solo/lifetime activation, workspace admin bootstrap, workspace member invite.

const FROM = 'Glitches <glitches@studionope.nl>';
const MARKETING = () => Deno.env.get('MARKETING_SITE_URL') ?? 'https://glitches.studionope.nl';

type SoloCtx = { type: 'solo' | 'lifetime' };
type BootstrapCtx = { type: 'workspace_admin_bootstrap' };
type MemberCtx = { type: 'workspace_member'; workspaceName: string };
export type EmailContext = SoloCtx | BootstrapCtx | MemberCtx;

export interface BuildArgs {
  email: string;
  key: string;
  context: EmailContext;
}

export function buildActivationEmail(args: BuildArgs): {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
} {
  const activateUrl = `${MARKETING()}/activate?email=${encodeURIComponent(args.email)}&key=${encodeURIComponent(args.key)}`;
  const subject = subjectFor(args.context);
  const greeting = greetingFor(args.context);

  const html = `
<!doctype html><html><body style="font-family: -apple-system, system-ui, sans-serif; background: #fff; color: #111; padding: 24px;">
  <div style="max-width: 480px; margin: 0 auto;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${escapeHtml(greeting)}</h1>
    <p style="line-height: 1.5; margin: 0 0 24px;">${bodyCopyFor(args.context)}</p>
    <p><a href="${activateUrl}" style="display: inline-block; background: #111; color: #fff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">Activate Glitches</a></p>
    <p style="margin-top: 32px; font-size: 13px; color: #666;">Or activate manually in the extension:</p>
    <pre style="font-family: ui-monospace, monospace; font-size: 13px; background: #f5f5f5; padding: 12px; border-radius: 6px; user-select: all;">Email: ${escapeHtml(args.email)}
Key:   ${escapeHtml(args.key)}</pre>
    <p style="margin-top: 32px; font-size: 12px; color: #999;">Need help? Reply to this email or contact <a href="mailto:support@studionope.nl" style="color: #999;">support@studionope.nl</a>.</p>
  </div>
</body></html>`.trim();

  const text = `${greeting}

${stripHtml(bodyCopyFor(args.context))}

Activate: ${activateUrl}

Or activate manually in the extension:
  Email: ${args.email}
  Key:   ${args.key}

Need help? Reply to this email or contact support@studionope.nl.`;

  return { from: FROM, to: args.email, subject, html, text };
}

function subjectFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
    case 'lifetime':
      return 'Activate Glitches';
    case 'workspace_admin_bootstrap':
      return 'Your Glitches workspace is ready';
    case 'workspace_member':
      return `${ctx.workspaceName} invited you to Glitches`;
  }
}

function greetingFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
    case 'lifetime':
      return 'Welcome to Glitches';
    case 'workspace_admin_bootstrap':
      return 'Your workspace is ready';
    case 'workspace_member':
      return `You've been invited to Glitches`;
  }
}

function bodyCopyFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
      return 'Your 7-day free trial is active. Click below to activate the extension — it only takes a second.';
    case 'lifetime':
      return 'Your lifetime license is active. Click below to activate the extension.';
    case 'workspace_admin_bootstrap':
      return 'Thanks for subscribing. Click below to activate Glitches and set up your team workspace.';
    case 'workspace_member':
      return `${escapeHtml((ctx as MemberCtx).workspaceName)} added you as a member. Click below to activate the extension and start reporting issues.`;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, '');
}
