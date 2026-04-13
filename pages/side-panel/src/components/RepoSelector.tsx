interface RepoSelectorProps {
  selectedRepo: string;
  repos: string[];
  onChange: (repo: string) => void;
  onOpenSettings?: (section?: string) => void;
}

export default function RepoSelector({ selectedRepo, repos, onChange, onOpenSettings }: RepoSelectorProps) {
  if (repos.length === 0) {
    return (
      <section className="repo-selector">
        <h2 className="repo-selector-label">Repository</h2>
        <button onClick={() => onOpenSettings?.('repos')} className="repo-selector-empty-btn">
          <span>Add a repository in Settings</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="repo-selector-empty-icon">
            <path
              d="M9.5 5.75L15.75 12L9.5 18.25"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </section>
    );
  }

  return (
    <section className="repo-selector">
      <h2 className="repo-selector-label">
        <label htmlFor="repo-selector">Repository</label>
      </h2>
      <div className="repo-selector-row">
        <select
          id="repo-selector"
          value={selectedRepo}
          onChange={e => onChange(e.target.value)}
          className="repo-selector-select">
          {repos.map(repo => (
            <option key={repo} value={repo}>
              {repo}
            </option>
          ))}
        </select>
        {selectedRepo && (
          <button
            onClick={() => chrome.tabs.create({ url: `https://github.com/${selectedRepo}` })}
            title="Open on GitHub"
            className="icon-btn repo-selector-open-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M9.75027 5.52371L10.7168 4.55722C13.1264 2.14759 17.0332 2.14759 19.4428 4.55722C21.8524 6.96684 21.8524 10.8736 19.4428 13.2832L18.4742 14.2519M5.52886 9.74513L4.55722 10.7168C2.14759 13.1264 2.1476 17.0332 4.55722 19.4428C6.96684 21.8524 10.8736 21.8524 13.2832 19.4428L14.2478 18.4782M9.5 14.5L14.5 9.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>
    </section>
  );
}
