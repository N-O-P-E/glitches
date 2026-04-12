import { useState } from 'react';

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
  const [headerHovered, setHeaderHovered] = useState(false);
  const [btnHovered, setBtnHovered] = useState(false);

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
    <div
      style={{
        background: 'var(--bg-input)',
        border: `1px solid ${expanded ? 'var(--accent-link)' : 'var(--border-default)'}`,
        borderRadius: 10,
        overflow: expanded ? 'visible' : 'hidden',
        transition: 'border-color 0.15s ease',
      }}>
      {/* Header row */}
      <button
        onClick={onToggleExpand}
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          width: '100%',
          padding: '12px 14px',
          background: headerHovered ? 'var(--accent-10)' : 'transparent',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          color: 'var(--text-primary)',
          boxSizing: 'border-box',
          transition: 'background 0.15s ease',
        }}>
        {/* Icon */}
        <div
          style={{
            width: 24,
            height: 24,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-primary)',
          }}>
          {icon}
        </div>

        {/* Name + description */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}>
            <span
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--text-primary)',
                lineHeight: 1.3,
              }}>
              {name}
            </span>
            {badge && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: 'var(--accent-link)',
                  background: 'var(--accent-10)',
                  padding: '1px 6px',
                  borderRadius: 4,
                  letterSpacing: '0.02em',
                  lineHeight: 1.6,
                  flexShrink: 0,
                }}>
                {badge}
              </span>
            )}
          </div>
          <div
            style={{
              fontSize: 11,
              color: connected && connectedUser ? 'var(--status-success, #4caf50)' : 'var(--text-secondary)',
              marginTop: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
            {statusText}
          </div>
        </div>

        {/* Action button */}
        <button
          onClick={handleActionClick}
          onMouseEnter={e => {
            e.stopPropagation();
            setBtnHovered(true);
          }}
          onMouseLeave={e => {
            e.stopPropagation();
            setBtnHovered(false);
          }}
          style={{
            flexShrink: 0,
            padding: '5px 12px',
            borderRadius: 6,
            border: connected
              ? `1px solid ${btnHovered ? 'var(--status-error, #f44336)' : 'var(--border-default)'}`
              : `1px solid ${btnHovered ? 'var(--accent-link)' : 'var(--border-default)'}`,
            background: connected
              ? btnHovered
                ? 'rgba(244,67,54,0.08)'
                : 'transparent'
              : btnHovered
                ? 'var(--accent-10)'
                : 'transparent',
            color: connected
              ? btnHovered
                ? 'var(--status-error, #f44336)'
                : 'var(--text-secondary)'
              : btnHovered
                ? 'var(--accent-link)'
                : 'var(--text-secondary)',
            fontSize: 12,
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            fontFamily: 'var(--font-body)',
          }}>
          {actionLabel}
        </button>
      </button>

      {/* Expanded form content */}
      {expanded && (
        <div
          style={{
            borderTop: '1px solid var(--border-default)',
            padding: '14px 14px',
          }}>
          {children}
        </div>
      )}
    </div>
  );
}
