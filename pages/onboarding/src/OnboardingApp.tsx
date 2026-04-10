import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';
import WelcomeStep from './steps/WelcomeStep';
import { useState } from 'react';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete';

const STEPS: Step[] = ['welcome', 'platforms', 'github', 'jira', 'productive', 'complete'];

export default function OnboardingApp() {
  const [step, setStep] = useState<Step>('welcome');

  const stepIndex = STEPS.indexOf(step);

  const goNext = () => {
    const next = STEPS[stepIndex + 1];
    if (next) setStep(next);
  };

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />
      <ProgressBar totalSteps={3} currentIndex={Math.min(stepIndex, 2)} />
      <div className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-16 pt-8">
        <div className="w-full max-w-lg">
          {step === 'welcome' && <WelcomeStep onNext={() => setStep('platforms')} />}
          {step === 'platforms' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Choose your platforms</h1>
              <p className="text-text-secondary mt-2 text-sm">Platform selection step — coming soon.</p>
              <button onClick={goNext} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
          )}
          {step === 'github' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect GitHub</h1>
              <p className="text-text-secondary mt-2 text-sm">GitHub setup step — coming soon.</p>
              <button onClick={goNext} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
          )}
          {step === 'jira' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Jira</h1>
              <p className="text-text-secondary mt-2 text-sm">Jira setup step — coming soon.</p>
              <button onClick={goNext} className="text-accent mt-4 text-sm underline">
                Next
              </button>
            </div>
          )}
          {step === 'productive' && (
            <div>
              <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Connect Productive</h1>
              <p className="text-text-secondary mt-2 text-sm">Productive setup step — coming soon.</p>
              <button onClick={goNext} className="text-accent mt-4 text-sm underline">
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
