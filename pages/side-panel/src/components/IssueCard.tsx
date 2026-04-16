import type { PageIssue } from '@extension/shared';

interface IssueCardProps {
  issue: PageIssue;
}

const timeAgo = (dateString: string): string => {
  const now = Date.now();
  const date = new Date(dateString).getTime();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
};

export default function IssueCard({ issue }: IssueCardProps) {
  const isOpen = issue.state === 'open';

  const handleClick = () => {
    chrome.tabs.create({ url: issue.html_url });
  };

  return (
    <button onClick={handleClick} className="issue-card">
      <div className="issue-card-thumbnail">
        {issue.screenshot_url ? (
          <img src={issue.screenshot_url} alt="" className="issue-card-thumbnail-image" />
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <rect x="1" y="3" width="14" height="10" rx="1.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
            <circle cx="5" cy="7" r="1.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
            <path d="M4 12L7 9L9 11L11 8L13 12" stroke="currentColor" strokeWidth="1" opacity="0.5" />
          </svg>
        )}
      </div>

      <div className="issue-card-content">
        <div className="issue-card-title">{issue.title}</div>
        <div className="issue-card-meta">
          {issue.author && (
            <span className="issue-card-author">
              {issue.author_avatar && <img src={issue.author_avatar} alt="" className="issue-card-author-avatar" />}
              <span>{issue.author}</span>
            </span>
          )}
          <span className="issue-card-status">
            <span
              className={`issue-card-status-dot ${isOpen ? 'issue-card-status-dot--open' : 'issue-card-status-dot--closed'}`}
            />
            {isOpen ? 'Open' : 'Closed'}
          </span>
          <span>#{issue.number}</span>
          <span>{timeAgo(issue.created_at)}</span>
        </div>
      </div>
    </button>
  );
}
