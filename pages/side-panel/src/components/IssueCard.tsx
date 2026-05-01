import { useState } from 'react';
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

const platformLabel = (platform: PageIssue['platform']): string =>
  platform === 'jira' ? 'Jira' : platform === 'productive' ? 'Productive' : 'GitHub';

const platformShortLabel = (platform: PageIssue['platform']): string =>
  platform === 'jira' ? 'JIRA' : platform === 'productive' ? 'PRD' : 'GH';

const ThumbnailPlaceholder = () => (
  <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="1" y="3" width="14" height="10" rx="1.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
    <circle cx="5" cy="7" r="1.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
    <path d="M4 12L7 9L9 11L11 8L13 12" stroke="currentColor" strokeWidth="1" opacity="0.5" />
  </svg>
);

export default function IssueCard({ issue }: IssueCardProps) {
  const isOpen = issue.state === 'open';
  const platform = issue.platform ?? 'github';
  // Jira/Productive surface a key (PROJ-123 / task UUID) instead of GitHub's
  // numeric id. Fall back to nothing when no identifier is available.
  const identifier = issue.key ? issue.key : issue.number ? `#${issue.number}` : '';

  // GitHub release-asset thumbnails require a github.com session to load — in
  // dev (or for users who aren't signed into github.com) the <img> 404s. Track
  // the failure so we can swap to the placeholder instead of leaving the
  // browser's broken-image glyph on screen.
  const [thumbErrored, setThumbErrored] = useState(false);
  const showThumb = !!issue.screenshot_url && !thumbErrored;

  // Author avatar is similarly best-effort — collapse cleanly if it 404s.
  const [avatarErrored, setAvatarErrored] = useState(false);
  const showAvatar = !!issue.author_avatar && !avatarErrored;

  const handleClick = () => {
    chrome.tabs.create({ url: issue.html_url });
  };

  return (
    <button onClick={handleClick} className="issue-card">
      <div className="issue-card-thumbnail">
        {showThumb ? (
          <img
            src={issue.screenshot_url}
            alt=""
            className="issue-card-thumbnail-image"
            onError={() => setThumbErrored(true)}
          />
        ) : (
          <ThumbnailPlaceholder />
        )}
      </div>

      <div className="issue-card-content">
        <div className="issue-card-title">{issue.title}</div>
        <div className="issue-card-meta">
          <span
            className={`issue-card-platform-badge issue-card-platform-badge--${platform}`}
            title={issue.author ? `${platformLabel(platform)} · ${issue.author}` : `${platformLabel(platform)} ticket`}
            aria-label={platformLabel(platform)}>
            {platformShortLabel(platform)}
          </span>
          {showAvatar && (
            <img
              src={issue.author_avatar}
              alt=""
              className="issue-card-author-avatar"
              title={issue.author}
              onError={() => setAvatarErrored(true)}
            />
          )}
          <span className="issue-card-status">
            <span
              className={`issue-card-status-dot ${isOpen ? 'issue-card-status-dot--open' : 'issue-card-status-dot--closed'}`}
            />
            {isOpen ? 'Open' : 'Closed'}
          </span>
          {identifier && <span className="issue-card-identifier">{identifier}</span>}
          <span className="issue-card-time">{timeAgo(issue.created_at)}</span>
        </div>
      </div>
    </button>
  );
}
