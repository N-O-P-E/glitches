import { useState } from 'react';

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const WorkspaceCard = () => {
  const [companyCode, setCompanyCode] = useState('');

  return (
    <section>
      <div className="border-border bg-bg w-full rounded-[var(--nope-card-radius)] border">
        <div className="border-border flex items-center gap-[var(--nope-card-gap)] border-b p-[var(--nope-card-padding)]">
          <span className="text-text-primary text-sm font-medium">Workspace</span>
        </div>
        <div className="p-[var(--nope-card-padding)]">
          <span className="text-text-primary mb-0.5 block text-xs font-medium">Company workspace</span>
          <span className="text-text-tertiary mb-[var(--nope-space-md)] block text-[11px]">
            Join a managed workspace. Connectors and settings will be handled by your company — no individual API keys
            needed.
          </span>
          <div className="flex gap-[var(--nope-space-sm)]">
            <input
              type="text"
              value={companyCode}
              onChange={e => setCompanyCode(e.target.value)}
              onKeyDown={e =>
                e.key === 'Enter' && companyCode.trim() && alert('Company workspace feature coming soon.')
              }
              placeholder="Enter company code"
              className="input flex-1"
            />
            <button
              onClick={() => companyCode.trim() && alert('Company workspace feature coming soon.')}
              disabled={!companyCode.trim()}
              title="Connect"
              className="flex cursor-pointer items-center justify-center disabled:cursor-not-allowed"
              style={{
                height: 32,
                width: 32,
                padding: 0,
                flexShrink: 0,
                borderRadius: 'var(--nope-input-radius)',
                background: companyCode.trim() ? 'var(--nope-text-primary)' : 'var(--nope-input-bg)',
                border: companyCode.trim() ? 'none' : '1px solid var(--nope-input-border)',
                color: companyCode.trim() ? 'var(--nope-bg)' : 'var(--nope-text-tertiary)',
              }}>
              <IconCheck />
            </button>
          </div>
          <span className="text-text-tertiary mt-[var(--nope-space-sm)] block text-[11px]">
            Contact your company administrator to get a workspace code.
          </span>
        </div>
      </div>
    </section>
  );
};

export { WorkspaceCard };
