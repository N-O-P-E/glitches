import { useState, useCallback } from 'react';

interface InviteCodeSectionProps {
  onBrandApplied?: (brand: { name: string; accent: string }) => void;
}

type InviteState = 'idle' | 'validating' | 'success' | 'error';

export default function InviteCodeSection({ onBrandApplied }: InviteCodeSectionProps) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<InviteState>('idle');
  const [error, setError] = useState('');

  const handleApply = useCallback(async () => {
    if (!code.trim()) return;
    setState('validating');
    setError('');

    // Simulate validation delay
    await new Promise(r => setTimeout(r, 1200));

    // For now, accept any non-empty code as valid
    // Real validation will come from backend later
    const trimmed = code.trim().toLowerCase();
    if (trimmed.length < 3) {
      setState('error');
      setError('Invalid invite code. Check for typos or ask your team admin.');
      return;
    }

    setState('success');

    // Trigger brand reveal transition after brief success state
    setTimeout(() => {
      onBrandApplied?.({ name: code.trim(), accent: '#de0015' });
    }, 800);
  }, [code, onBrandApplied]);

  return (
    <div className="relative overflow-hidden">
      {/* Purple gradient background */}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(135deg, rgba(91,108,247,0.08) 0%, rgba(91,108,247,0.04) 100%)' }}
      />
      {/* Glow blob top-right */}
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(91,108,247,0.2), transparent 70%)' }}
      />

      <div className="relative flex flex-col gap-[var(--nope-space-md)] p-[var(--nope-card-padding)]">
        {/* Label */}
        <div className="flex items-center gap-[var(--nope-space-sm)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="text-accent flex-shrink-0">
            <path
              d="M2.75 20.25L21.25 20.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M4.75 19.7499L10.7628 3.99207C11.3122 2.55237 13.2148 2.24862 14.1851 3.44572L18.2143 8.41655H14.2786L19.25 19.7499"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="square"
              strokeLinejoin="round"
            />
            <path
              d="M12.8594 15.1523C12.9598 15.3674 13.1326 15.5402 13.3477 15.6406L13.582 15.75L13.3477 15.8594C13.1326 15.9598 12.9598 16.1326 12.8594 16.3477L12.75 16.582L12.6406 16.3477L12.5996 16.2695C12.4963 16.0909 12.3406 15.9473 12.1523 15.8594L11.917 15.75L12.1523 15.6406C12.3674 15.5402 12.5402 15.3674 12.6406 15.1523L12.75 14.917L12.8594 15.1523Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M9.85938 11.1523C9.95975 11.3674 10.1326 11.5402 10.3477 11.6406L10.582 11.75L10.3477 11.8594C10.1326 11.9598 9.95975 12.1326 9.85938 12.3477L9.75 12.582L9.64062 12.3477L9.59961 12.2695C9.49634 12.0909 9.34062 11.9473 9.15234 11.8594L8.91699 11.75L9.15234 11.6406C9.36738 11.5402 9.54025 11.3674 9.64062 11.1523L9.75 10.917L9.85938 11.1523Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
          <span className="text-accent text-sm font-medium">Have an invite code?</span>
        </div>

        {/* Input + Apply */}
        <div className="flex gap-[var(--nope-space-sm)]">
          <input
            type="text"
            value={code}
            onChange={e => {
              setCode(e.target.value);
              if (state === 'error') setState('idle');
            }}
            onKeyDown={e => e.key === 'Enter' && handleApply()}
            placeholder="Enter..."
            disabled={state === 'validating' || state === 'success'}
            className="text-text-primary placeholder:text-text-tertiary border-accent/25 focus:border-accent/50 h-8 flex-1 rounded-[var(--nope-radius-md)] border bg-transparent px-[var(--nope-space-md)] text-sm outline-none transition-all focus:shadow-[0_0_0_3px_rgba(91,108,247,0.08)] disabled:opacity-60"
          />
          <button
            onClick={handleApply}
            disabled={state === 'validating' || state === 'success'}
            className="bg-accent flex h-8 cursor-pointer items-center justify-center rounded-[var(--nope-radius-md)] px-[var(--nope-space-lg)] text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ minWidth: 70 }}>
            {state === 'validating' ? (
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : state === 'success' ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M4.75 12.75L10 18.25L19.25 5.75" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            ) : (
              'Apply'
            )}
          </button>
        </div>

        {/* Error message */}
        {state === 'error' && <p className="text-accent-red -mt-1 text-xs">{error}</p>}

        {/* Branded workspace banner */}
        <div
          className="flex cursor-pointer items-center gap-[var(--nope-space-md)] rounded-[var(--nope-radius-md)] p-[var(--nope-space-sm)] transition-all hover:opacity-90"
          style={{ background: 'rgba(91,108,247,0.06)', border: '1px solid rgba(91,108,247,0.1)' }}>
          {/* Magic wand icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="text-accent flex-shrink-0">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M10.1067 10.9916C9.64821 11.2855 9.5 11.6008 9.5 11.8333C9.5 12.0659 9.64821 12.3812 10.1067 12.6751C10.5568 12.9636 11.2242 13.1667 12 13.1667C12.7758 13.1667 13.4432 12.9636 13.8933 12.6751C14.3518 12.3812 14.5 12.0659 14.5 11.8333C14.5 11.6008 14.3518 11.2855 13.8933 10.9916C13.4432 10.703 12.7758 10.5 12 10.5C11.2242 10.5 10.5568 10.703 10.1067 10.9916ZM14.5 14.0593C13.8028 14.4489 12.9268 14.6667 12 14.6667C11.0732 14.6667 10.1972 14.4489 9.5 14.0593V18.0833C9.5 18.3159 9.64821 18.6312 10.1067 18.9251C10.5568 19.2136 11.2242 19.4167 12 19.4167C12.7758 19.4167 13.4432 19.2136 13.8933 18.9251C14.3518 18.6312 14.5 18.3159 14.5 18.0833V14.0593ZM16 11.8333C16 10.9153 15.4207 10.1889 14.7028 9.72878C13.9768 9.26335 13.0191 9 12 9C10.9809 9 10.0232 9.26335 9.29715 9.72878C8.57933 10.1889 8 10.9153 8 11.8333V22.25C8 22.6642 8.33579 23 8.75 23C9.16421 23 9.5 22.6642 9.5 22.25V20.3093C10.1972 20.6989 11.0732 20.9167 12 20.9167C12.9268 20.9167 13.8028 20.6989 14.5 20.3093V22.25C14.5 22.6642 14.8358 23 15.25 23C15.6642 23 16 22.6642 16 22.25V11.8333Z"
              fill="currentColor"
            />
            <path
              d="M4.64242 5.21641C4.78975 4.92192 5.21024 4.92192 5.35756 5.21642C6.11192 6.72429 6.27462 6.88668 7.7829 7.6404C8.07756 7.78765 8.07756 8.2079 7.7829 8.35514C6.27462 9.10886 6.11192 9.27126 5.35756 10.7791C5.21024 11.0736 4.78975 11.0736 4.64242 10.7791C3.88806 9.27126 3.72536 9.10886 2.21708 8.35514C1.92243 8.2079 1.92243 7.78765 2.21709 7.6404C3.72536 6.88668 3.88806 6.72429 4.64242 5.21641Z"
              fill="currentColor"
            />
            <path
              d="M11.6385 1.22087C11.7858 0.926377 12.2063 0.926378 12.3537 1.22087C13.108 2.72874 13.2707 2.89114 14.779 3.64485C15.0737 3.7921 15.0737 4.21235 14.779 4.3596C13.2707 5.11332 13.108 5.27571 12.3537 6.78359C12.2063 7.07808 11.7858 7.07808 11.6385 6.78358C10.8842 5.27571 10.7215 5.11332 9.21319 4.3596C8.91853 4.21235 8.91853 3.7921 9.21319 3.64485C10.7215 2.89114 10.8842 2.72874 11.6385 1.22087Z"
              fill="currentColor"
            />
            <path
              d="M18.6346 5.21641C18.7819 4.92192 19.2024 4.92192 19.3498 5.21642C20.1041 6.72429 20.2668 6.88668 21.7751 7.6404C22.0698 7.78765 22.0698 8.2079 21.7751 8.35514C20.2668 9.10886 20.1041 9.27126 19.3498 10.7791C19.2024 11.0736 18.7819 11.0736 18.6346 10.7791C17.8803 9.27126 17.7176 9.10886 16.2093 8.35514C15.9146 8.2079 15.9146 7.78765 16.2093 7.6404C17.7176 6.88668 17.8803 6.72429 18.6346 5.21641Z"
              fill="currentColor"
            />
          </svg>
          <div className="flex-1">
            <div className="flex items-center gap-[var(--nope-space-sm)]">
              <span className="text-text-primary text-sm font-medium">Get your own branded workspace</span>
              <span className="bg-accent-secondary/15 text-accent-secondary rounded-[var(--nope-radius-full)] px-2 py-0.5 text-[10px] font-semibold">
                Populair
              </span>
            </div>
            <span className="text-text-tertiary text-xs">Custom branding and team management for agencies</span>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-accent flex-shrink-0">
            <path
              d="M9 6L15 12L9 18"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
