export default function OptionsApp() {
  return (
    <div className="bg-bg min-h-screen font-sans">
      <div className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-text-primary mb-2 text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-text-secondary mb-8 text-sm">Manage your Visual Issue Reporter configuration.</p>
        <p className="text-text-tertiary text-sm">
          Full settings page coming soon. Use the onboarding page to configure connectors.
        </p>
        <button
          onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') })}
          className="bg-text-primary text-bg mt-4 h-9 cursor-pointer rounded-[var(--nope-radius-md)] px-4 text-sm font-medium transition-opacity hover:opacity-90">
          Open onboarding
        </button>
      </div>
    </div>
  );
}
