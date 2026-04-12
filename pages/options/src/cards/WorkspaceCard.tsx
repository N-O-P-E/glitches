import { FormField, Icon, SettingsCard } from '@extension/ui';
import { useState } from 'react';

const WorkspaceCard = () => {
  const [companyCode, setCompanyCode] = useState('');

  return (
    <section>
      <SettingsCard title="Workspace">
        <div className="card-section">
          <FormField
            label="Company workspace"
            htmlFor="workspace-company-code"
            subtitle="Join a managed workspace. Connectors and settings will be handled by your company — no individual API keys needed.">
            <div className="flex gap-[var(--nope-space-sm)]">
              <input
                id="workspace-company-code"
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
                <Icon name="check" size="sm" />
              </button>
            </div>
            <span className="text-text-tertiary text-xxs mt-[var(--nope-space-sm)] block">
              Contact your company administrator to get a workspace code.
            </span>
          </FormField>
        </div>
      </SettingsCard>
    </section>
  );
};

export { WorkspaceCard };
