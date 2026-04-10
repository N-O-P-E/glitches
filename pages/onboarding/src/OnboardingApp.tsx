import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';
import PlatformStep from './steps/PlatformStep';
import WelcomeStep from './steps/WelcomeStep';
import { useState, useCallback } from 'react';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete';

const SETUP_STEPS: Step[] = ['github', 'jira', 'productive'];

export default function OnboardingApp() {
  const [step, setStep] = useState<Step>('welcome');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);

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
      <ProgressBar totalSteps={3} currentIndex={Math.min(stepIndex, 2)} />
      <div className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-16 pt-8">
        <div className="w-full max-w-lg">
          {step === 'welcome' && <WelcomeStep onNext={() => setStep('platforms')} />}
          {step === 'platforms' && (
            <PlatformStep
              onNext={() => goNextFrom('platforms')}
              onBack={() => goBackFrom('platforms')}
              selectedPlatforms={selectedPlatforms}
              onTogglePlatform={togglePlatform}
            />
          )}
          {step === 'github' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect GitHub</h1>
              <p className="text-text-secondary mt-2 text-sm">GitHub setup step — coming soon.</p>
              <button onClick={() => goNextFrom('github')} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
          )}
          {step === 'jira' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Jira</h1>
              <p className="text-text-secondary mt-2 text-sm">Jira setup step — coming soon.</p>
              <button onClick={() => goNextFrom('jira')} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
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
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">All set!</h1>
              <p className="text-text-secondary mt-2 text-sm">Setup complete step — coming soon.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
