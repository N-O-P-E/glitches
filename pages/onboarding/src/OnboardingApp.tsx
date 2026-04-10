import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';
import ThemeToggle from './components/ThemeToggle';
import CompleteStep from './steps/CompleteStep';
import GitHubSetupStep from './steps/GitHubSetupStep';
import JiraSetupStep from './steps/JiraSetupStep';
import PlatformStep from './steps/PlatformStep';
import WelcomeStep from './steps/WelcomeStep';
import { useState, useCallback } from 'react';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete';

const SETUP_STEPS: Step[] = ['github', 'jira', 'productive'];

export default function OnboardingApp() {
  const [step, setStep] = useState<Step>('welcome');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [blurring, setBlurring] = useState(false);
  const [brandReveal, setBrandReveal] = useState<{ name: string; accent: string } | null>(null);
  const [showBrandContent, setShowBrandContent] = useState(false);

  const handleBrandApplied = useCallback((brand: { name: string; accent: string }) => {
    setBrandReveal(brand);
    // Step 1: Blur out current content
    setBlurring(true);
    // Step 2: While blurred, swap to brand reveal
    setTimeout(() => {
      setShowBrandContent(true);
      // Step 3: Unblur to reveal branded content
      setTimeout(() => setBlurring(false), 300);
    }, 800);
    // Step 4: After viewing branded content, advance to platforms
    setTimeout(() => {
      setStep('platforms');
      setBlurring(false);
      setShowBrandContent(false);
      setBrandReveal(null);
    }, 3500);
  }, []);

  const togglePlatform = useCallback((id: string) => {
    setSelectedPlatforms(prev => (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]));
  }, []);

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
    [getStepSequence],
  );

  const goBackFrom = useCallback(
    (current: Step) => {
      const sequence = getStepSequence();
      const idx = sequence.indexOf(current);
      const prev = sequence[idx - 1];
      if (prev) setStep(prev);
    },
    [getStepSequence],
  );

  const stepSequence = getStepSequence();
  const stepIndex = stepSequence.indexOf(step);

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
      <ProgressBar totalSteps={3} currentIndex={Math.min(stepIndex, 2)} />
      {/* Brand reveal overlay — shown while main content is blurred */}
      {showBrandContent && brandReveal && (
        <div className="fade-in fixed inset-0 z-30 flex items-center justify-center px-6">
          <div className="w-full max-w-lg text-center">
            <div
              className="mx-auto mb-[var(--nope-space-lg)] flex h-14 w-14 items-center justify-center rounded-[var(--nope-radius-lg)]"
              style={{ background: brandReveal.accent }}>
              <span className="text-lg font-bold text-white">{brandReveal.name.slice(0, 2).toUpperCase()}</span>
            </div>
            <h2 className="text-text-primary text-xl font-semibold tracking-tight">Welcome to {brandReveal.name}</h2>
            <p className="text-text-secondary mt-2 text-sm">Your branded workspace is ready</p>
            <div className="border-border bg-bg mx-auto mt-[var(--nope-space-xl)] max-w-sm overflow-hidden rounded-[var(--nope-radius-md)] border text-left">
              <div className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-space-md)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-accent-green">
                  <path
                    d="M4.75 12.75L10 18.25L19.25 5.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-text-primary text-xs">Custom branding applied</span>
              </div>
              <div className="border-border flex items-center gap-[var(--nope-space-sm)] border-b p-[var(--nope-space-md)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-accent-green">
                  <path
                    d="M4.75 12.75L10 18.25L19.25 5.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-text-primary text-xs">Studio N.O.P.E. branding hidden</span>
              </div>
              <div className="flex items-center gap-[var(--nope-space-sm)] p-[var(--nope-space-md)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-accent-green">
                  <path
                    d="M4.75 12.75L10 18.25L19.25 5.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-text-primary text-xs">Team connectors pre-configured</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-16 pt-8 transition-all duration-700"
        style={blurring ? { filter: 'blur(12px) saturate(0.5)', opacity: 0.3 } : {}}>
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
        </div>
      </div>
    </div>
  );
}
