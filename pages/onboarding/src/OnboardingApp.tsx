import DotGridBackground from './components/DotGridBackground';
import { Footer } from './components/Footer';
import ProgressBar from './components/ProgressBar';
import { initTheme } from './lib/applyTheme';
import ConnectStep from './steps/ConnectStep';
import NameThemeStep from './steps/NameThemeStep';
import PlatformStep, { ANNOTATION_ONLY } from './steps/PlatformStep';
import { useCallback, useEffect, useState } from 'react';

type Step = 'name' | 'platforms' | 'connect';

const VALID_STEPS: Step[] = ['name', 'platforms', 'connect'];

const getStepFromURL = (): Step => {
  const params = new URLSearchParams(window.location.search);
  const s = params.get('step') as Step | null;
  return s && VALID_STEPS.includes(s) ? s : 'name';
};

const setStepInURL = (step: Step) => {
  const url = new URL(window.location.href);
  url.searchParams.set('step', step);
  window.history.replaceState({}, '', url.toString());
};

// Reads the cached entitlement JWT's workspace claims. We don't need to hit
// the network here — `pages/activate` and `pages/welcome` always write a
// fresh cache before routing here.
const readWorkspaceContext = async (): Promise<{
  workspaceJiraPreconfigured: boolean;
}> => {
  const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
  const claims = (cache as { claims?: { workspace_role?: string; workspace_site_url?: string } } | undefined)?.claims;
  // Members (employee role) get the workspace Jira site preconfigured — they
  // don't need (and shouldn't use) a personal Jira token. Owners see the
  // personal-token form on top of their workspace Jira, same as solo users.
  return {
    workspaceJiraPreconfigured: claims?.workspace_role === 'employee' && !!claims?.workspace_site_url,
  };
};

export default function OnboardingApp() {
  const [step, setStepState] = useState<Step>(getStepFromURL);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [workspaceJiraPreconfigured, setWorkspaceJiraPreconfigured] = useState(false);

  const setStep = useCallback((s: Step) => {
    setStepState(s);
    setStepInURL(s);
  }, []);

  // Apply the stored theme family + mode to <html data-theme> and live-update
  // when NameThemeStep or the footer paintbrush change it.
  useEffect(() => initTheme(), []);

  // Sync URL on popstate (browser back/forward)
  useEffect(() => {
    const handler = () => setStepState(getStepFromURL());
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);

  // Load selected platforms + workspace context from storage on mount
  useEffect(() => {
    chrome.storage.local.get('selectedPlatforms', result => {
      if (Array.isArray(result.selectedPlatforms)) {
        setSelectedPlatforms(result.selectedPlatforms);
      }
    });
    void readWorkspaceContext().then(ctx => setWorkspaceJiraPreconfigured(ctx.workspaceJiraPreconfigured));
  }, []);

  // Persist selection on change
  useEffect(() => {
    chrome.storage.local.set({ selectedPlatforms });
  }, [selectedPlatforms]);

  // Mutual exclusion: the annotation-only tile and the tracker tiles can't
  // both be selected. Centralising the logic here keeps PlatformStep stateless.
  const togglePlatform = useCallback((id: string) => {
    setSelectedPlatforms(prev => {
      if (id === ANNOTATION_ONLY) {
        // Toggling annotation-only clears any tracker selections
        return prev.includes(ANNOTATION_ONLY) ? [] : [ANNOTATION_ONLY];
      }
      // Toggling a tracker clears any existing annotation-only selection
      const withoutAnnotation = prev.filter(p => p !== ANNOTATION_ONLY);
      return withoutAnnotation.includes(id) ? withoutAnnotation.filter(p => p !== id) : [...withoutAnnotation, id];
    });
  }, []);

  // Terminal action: mark onboarding done, tell the background to open the
  // side panel on the user's previous tab, and close the onboarding tab.
  const finish = useCallback(async () => {
    await chrome.storage.local.set({ onboardingCompleted: true });
    try {
      await chrome.runtime.sendMessage({ type: 'COMPLETE_ONBOARDING' });
    } catch {
      // Worker might be asleep — the message wakes it; even if it fails,
      // the tab-close below will still run and the user can click the
      // toolbar icon to open the panel.
    }
    window.close();
  }, []);

  // Step sequence adapts based on the annotation-only shortcut. If the user
  // picks "annotation tool only", there's nothing to connect, so Continue
  // from platforms finishes the tour directly.
  const goNextFromPlatforms = useCallback(() => {
    if (selectedPlatforms.includes(ANNOTATION_ONLY)) {
      void finish();
      return;
    }
    setStep('connect');
  }, [finish, selectedPlatforms, setStep]);

  const totalSteps = 3;
  const stepIndex = VALID_STEPS.indexOf(step);

  return (
    <div className="bg-bg relative min-h-screen font-sans">
      <DotGridBackground />

      <ProgressBar totalSteps={totalSteps} currentIndex={stepIndex} />

      <div className="relative z-[1] flex flex-1 items-start justify-center px-6 pb-24 pt-12">
        {/* Connect step widens to fit the side-by-side GitHub + Auto-fix
            cards plus the Jira / Productive rows. Other steps stay narrow
            so the form + copy don't float in a sea of whitespace. */}
        <div className={`w-full ${step === 'connect' ? 'max-w-5xl' : 'max-w-lg'}`}>
          {step === 'name' && <NameThemeStep onNext={() => setStep('platforms')} />}

          {step === 'platforms' && (
            <PlatformStep
              onNext={goNextFromPlatforms}
              onBack={() => setStep('name')}
              selectedPlatforms={selectedPlatforms}
              onTogglePlatform={togglePlatform}
              workspaceJiraPreconfigured={workspaceJiraPreconfigured}
            />
          )}

          {step === 'connect' && (
            <ConnectStep
              selectedPlatforms={selectedPlatforms}
              workspaceJiraPreconfigured={workspaceJiraPreconfigured}
              onNext={finish}
              onBack={() => setStep('platforms')}
            />
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
