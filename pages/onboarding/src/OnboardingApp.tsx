import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';
import StatusDot from './components/StatusDot';
import ThemeToggle from './components/ThemeToggle';
import CompleteStep from './steps/CompleteStep';
import GitHubSetupStep from './steps/GitHubSetupStep';
import JiraSetupStep from './steps/JiraSetupStep';
import PlatformStep from './steps/PlatformStep';
import WelcomeStep from './steps/WelcomeStep';
import { useState, useCallback, useEffect } from 'react';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete' | 'brand-reveal';

const SETUP_STEPS: Step[] = ['github', 'jira', 'productive'];
const VALID_STEPS: Step[] = ['welcome', 'platforms', 'github', 'jira', 'productive', 'complete', 'brand-reveal'];

const getStepFromURL = (): Step => {
  const params = new URLSearchParams(window.location.search);
  const s = params.get('step') as Step | null;
  return s && VALID_STEPS.includes(s) ? s : 'welcome';
};

const setStepInURL = (step: Step) => {
  const url = new URL(window.location.href);
  url.searchParams.set('step', step);
  window.history.replaceState({}, '', url.toString());
};

export default function OnboardingApp() {
  const [step, setStepState] = useState<Step>(getStepFromURL);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [brandReveal, setBrandReveal] = useState<{ name: string; accent: string } | null>(null);

  // Transition state: 'idle' | 'blurring-out' | 'blurred' | 'unblurring'
  const [transition, setTransition] = useState<'idle' | 'blurring-out' | 'blurred' | 'unblurring'>('idle');

  const setStep = useCallback((s: Step) => {
    setStepState(s);
    setStepInURL(s);
  }, []);

  // Sync URL on popstate (browser back/forward)
  useEffect(() => {
    const handler = () => setStepState(getStepFromURL());
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);

  // Load selected platforms from storage on mount
  useEffect(() => {
    chrome.storage.local.get('selectedPlatforms', result => {
      if (Array.isArray(result.selectedPlatforms)) {
        setSelectedPlatforms(result.selectedPlatforms);
      }
    });
  }, []);

  // Save selected platforms to storage when they change
  useEffect(() => {
    if (selectedPlatforms.length > 0) {
      chrome.storage.local.set({ selectedPlatforms });
    }
  }, [selectedPlatforms]);

  const togglePlatform = useCallback((id: string) => {
    setSelectedPlatforms(prev => (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]));
  }, []);

  const handleBrandApplied = useCallback(
    (brand: { name: string; accent: string }) => {
      setBrandReveal(brand);

      // Phase 1: blur out (700ms CSS transition)
      setTransition('blurring-out');

      // Phase 2: once blurred, swap content to brand-reveal step
      setTimeout(() => {
        setTransition('blurred');
        setStep('brand-reveal');

        // Phase 3: unblur to reveal branded content (700ms CSS transition)
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setTransition('unblurring');
            // Phase 4: transition complete
            setTimeout(() => setTransition('idle'), 700);
          });
        });
      }, 700);
    },
    [setStep],
  );

  // Build the dynamic step sequence based on selected platforms
  const getStepSequence = useCallback((): Step[] => {
    const setupSteps = SETUP_STEPS.filter(s => selectedPlatforms.includes(s));
    return ['welcome', 'platforms', ...setupSteps, 'complete'];
  }, [selectedPlatforms]);

  const goNextFrom = useCallback(
    (current: Step) => {
      const sequence = getStepSequence();
      const idx = sequence.indexOf(current);
      const next = sequence[idx + 1];
      if (next) setStep(next);
    },
    [getStepSequence, setStep],
  );

  const goBackFrom = useCallback(
    (current: Step) => {
      const sequence = getStepSequence();
      const idx = sequence.indexOf(current);
      const prev = sequence[idx - 1];
      if (prev) setStep(prev);
    },
    [getStepSequence, setStep],
  );

  const stepSequence = getStepSequence();
  const stepIndex = stepSequence.indexOf(step);
  const isBlurred = transition === 'blurring-out' || transition === 'blurred';

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      {/* Top bar */}
      <div className="fixed right-0 top-0 z-20 flex items-center gap-1 p-3">
        <ThemeToggle />
        <button
          onClick={() => window.close()}
          className="text-text-tertiary hover:text-text-primary hover:bg-bg-tertiary flex cursor-pointer items-center gap-1 rounded-[var(--nope-radius-md)] px-2.5 py-1 text-xs transition-colors">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          Close
        </button>
      </div>

      {step !== 'brand-reveal' && <ProgressBar totalSteps={3} currentIndex={Math.min(stepIndex, 2)} />}

      {/* Main content — blurs during brand transition */}
      <div
        className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-16 pt-8"
        style={{
          transition: 'filter 700ms ease, opacity 700ms ease',
          filter: isBlurred ? 'blur(16px) saturate(0.4)' : 'blur(0) saturate(1)',
          opacity: isBlurred ? 0.15 : 1,
        }}>
        <div className="w-full max-w-lg">
          {step === 'welcome' && (
            <WelcomeStep onNext={() => setStep('platforms')} onBrandApplied={handleBrandApplied} />
          )}
          {step === 'platforms' && (
            <PlatformStep
              onNext={() => goNextFrom('platforms')}
              onBack={() => goBackFrom('platforms')}
              selectedPlatforms={selectedPlatforms}
              onTogglePlatform={togglePlatform}
            />
          )}
          {step === 'github' && (
            <GitHubSetupStep
              onNext={() => goNextFrom('github')}
              onBack={() => goBackFrom('github')}
              onSkip={() => goNextFrom('github')}
            />
          )}
          {step === 'jira' && (
            <JiraSetupStep
              onNext={() => goNextFrom('jira')}
              onBack={() => goBackFrom('jira')}
              onSkip={() => goNextFrom('jira')}
            />
          )}
          {step === 'productive' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Productive</h1>
              <p className="text-text-secondary mt-2 text-sm">Productive setup step — coming soon.</p>
              <button onClick={() => goNextFrom('productive')} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
          )}
          {step === 'complete' && (
            <CompleteStep
              selectedPlatforms={selectedPlatforms}
              onComplete={() => {
                chrome.storage.local.set({ onboardingCompleted: true });
                window.close();
              }}
            />
          )}

          {/* Brand reveal — a real step, same layout position as other steps */}
          {step === 'brand-reveal' && brandReveal && (
            <div className="fade-in text-center">
              {/* Brand logo */}
              <div
                className="mx-auto mb-[var(--nope-space-xl)] flex h-14 w-14 items-center justify-center rounded-[var(--nope-radius-lg)]"
                style={{ background: brandReveal.accent }}>
                <span className="text-lg font-bold text-white">{brandReveal.name.slice(0, 2).toUpperCase()}</span>
              </div>

              <h2 className="text-text-primary text-xl font-semibold tracking-tight">Welcome to {brandReveal.name}</h2>
              <p className="text-text-secondary mx-auto mt-2 max-w-sm text-sm">Your branded workspace is ready</p>

              {/* Checklist */}
              <div className="border-border bg-bg mx-auto mt-[var(--nope-space-xl)] max-w-sm overflow-hidden rounded-[var(--nope-card-radius)] border text-left">
                {['Custom branding applied', 'Studio N.O.P.E. branding hidden', 'Team connectors pre-configured'].map(
                  (text, i) => (
                    <div
                      key={text}
                      className={`flex items-center gap-[var(--nope-space-sm)] p-[var(--nope-card-padding)] ${i < 2 ? 'border-border border-b' : ''}`}>
                      <StatusDot status="green" />
                      <span className="text-text-primary text-xs">{text}</span>
                    </div>
                  ),
                )}
              </div>

              {/* Continue button in brand accent */}
              <button
                onClick={() => setStep('platforms')}
                className="mx-auto mt-[var(--nope-space-xl)] flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[var(--nope-radius-md)] px-6 text-sm font-medium text-white transition-opacity hover:opacity-90"
                style={{ background: brandReveal.accent }}>
                Continue setup
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
