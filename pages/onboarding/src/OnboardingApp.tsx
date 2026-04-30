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

  // Terminal action: mark onboarding done, open the side panel on the user's
  // previous tab, and close the onboarding tab.
  //
  // `onboardingCompleted` is the "currently-active" flag used by the
  // background to enable the side panel on the active tab. It gets cleared
  // on sign-out. `onboardingCompletedEmails` is a persistent per-device
  // history of which accounts have finished onboarding — it survives
  // sign-out so the same user signing back in doesn't replay the tour.
  //
  // `chrome.sidePanel.open()` requires a valid user gesture. When we route
  // through the background worker via sendMessage, the gesture context is
  // lost by the time the handler actually runs — the call silently no-ops
  // and the user sees the onboarding tab close with no panel. Running the
  // entire sequence inline from the Finish/Continue click keeps the
  // transient-activation token alive through every await.
  const finish = useCallback(async () => {
    const { 'auth.email': email, onboardingCompletedEmails } = (await chrome.storage.local.get([
      'auth.email',
      'onboardingCompletedEmails',
    ])) as { 'auth.email'?: string; onboardingCompletedEmails?: string[] };
    const history = Array.isArray(onboardingCompletedEmails) ? onboardingCompletedEmails : [];
    const normalized = email?.trim().toLowerCase();
    const nextHistory = normalized && !history.includes(normalized) ? [...history, normalized] : history;
    await chrome.storage.local.set({ onboardingCompleted: true, onboardingCompletedEmails: nextHistory });

    // Pick the tab the side panel should attach to: prefer a real http(s)
    // page in this window, fall back to any other tab. The onboarding tab
    // itself is about to close so we never want it as the target.
    try {
      const [currentTab, tabs] = await Promise.all([
        chrome.tabs.getCurrent(),
        chrome.tabs.query({ currentWindow: true }),
      ]);
      const onboardingTabId = currentTab?.id;
      const candidate =
        tabs.find(t => t.id !== onboardingTabId && t.url && /^https?:\/\//.test(t.url)) ??
        tabs.find(t => t.id !== onboardingTabId);
      if (candidate?.id !== undefined) {
        await chrome.sidePanel.setOptions({
          tabId: candidate.id,
          enabled: true,
          path: 'side-panel/index.html',
        });
        await chrome.tabs.update(candidate.id, { active: true });
        await chrome.sidePanel.open({ tabId: candidate.id });
      }
    } catch {
      // Best-effort — if any of this fails the user can still click the
      // toolbar icon to open the panel manually.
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
    <div className="relative min-h-screen bg-bg font-sans">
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
