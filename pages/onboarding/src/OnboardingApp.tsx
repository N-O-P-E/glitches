import DotGridBackground from './components/DotGridBackground';
import ProgressBar from './components/ProgressBar';
import { useState } from 'react';

type Step = 'welcome' | 'platforms' | 'github' | 'jira' | 'productive' | 'complete';

const STEPS: Step[] = ['welcome', 'platforms', 'github', 'jira', 'productive', 'complete'];

export default function OnboardingApp() {
  const [step, setStep] = useState<Step>('welcome');

  const stepIndex = STEPS.indexOf(step);

  // Navigate to next step (will be wired to step components)
  const goNext = () => {
    const next = STEPS[stepIndex + 1];
    if (next) setStep(next);
  };

  // Keep goNext referenced to satisfy linter until steps are wired
  void goNext;

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />
      <ProgressBar totalSteps={3} currentIndex={Math.min(stepIndex, 2)} />
      <div className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-16 pt-8">
        <div className="w-full max-w-lg">
          <h1 className="text-text-primary text-2xl font-semibold tracking-tight">Welcome to Visual Issue Reporter</h1>
          <p className="text-text-secondary mt-2 text-sm">Onboarding page scaffold — steps coming soon.</p>
        </div>
      </div>
    </div>
  );
}
