interface ConnectionCardProps {
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  connectedUser?: string;
  badge?: string;
  locked?: boolean;
  expanded?: boolean;
  onToggleExpand: () => void;
  onDisconnect: () => void;
  children: React.ReactNode;
}

export default function ConnectionCard({
  name,
  description,
  icon,
  connected,
  connectedUser,
  badge,
  locked,
  expanded,
  onToggleExpand,
  onDisconnect,
  children,
}: ConnectionCardProps) {
  const actionLabel = connected ? 'Disconnect' : locked ? 'Unlock' : 'Connect';

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (connected) {
      onDisconnect();
    } else {
      onToggleExpand();
    }
  };

  const statusText = connected && connectedUser ? `Connected as ${connectedUser}` : description;

  return (
    <article className={`connection-card ${expanded ? 'connection-card--expanded' : ''}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="connection-card-header">
        <div className="connection-card-icon">{icon}</div>

        <div className="connection-card-content">
          <div className="connection-card-title-row">
            <span className="connection-card-title">{name}</span>
            {badge && <span className="connection-card-badge">{badge}</span>}
          </div>
          <div
            className={`connection-card-status ${connected && connectedUser ? 'connection-card-status--connected' : ''}`}>
            {statusText}
          </div>
        </div>

        <button
          type="button"
          onClick={handleActionClick}
          className={`connection-card-action ${connected ? 'connection-card-action--disconnect' : 'connection-card-action--connect'}`}>
          {actionLabel}
        </button>
      </div>

      {expanded && <div className="connection-card-body">{children}</div>}
    </article>
  );
}
