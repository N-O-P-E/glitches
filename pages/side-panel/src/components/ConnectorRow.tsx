import { Icon } from '@extension/ui';

type ConnectorDotTone = 'green' | 'red' | 'orange';
type ConnectorStatusTone = 'secondary' | 'tertiary';
type ConnectorChevronDirection = 'down' | 'right';

interface ConnectorRowProps {
  name: string;
  status: string;
  dotTone: ConnectorDotTone;
  statusTone: ConnectorStatusTone;
  chevronDirection: ConnectorChevronDirection;
  /** When false, omits the trailing chevron (e.g. static header rows that are not expandable). */
  showChevron?: boolean;
  borderTop?: boolean;
  borderBottom?: boolean;
  interactive?: boolean;
  onClick?: () => void;
  /** When provided, renders a toggle switch instead of status text + chevron.
   *  Only pass when multiple connectors are connected so the user has a reason to toggle. */
  isEnabled?: boolean;
  onToggle?: () => void;
}

const ConnectorRow = ({
  name,
  status,
  dotTone,
  statusTone,
  chevronDirection,
  showChevron = true,
  borderTop = false,
  borderBottom = false,
  interactive = true,
  onClick,
  isEnabled,
  onToggle,
}: ConnectorRowProps) => {
  const hasToggle = isEnabled !== undefined && onToggle !== undefined;

  const baseClasses = [
    'sidepanel-connector-row',
    borderTop ? 'sidepanel-connector-row--border-top' : '',
    borderBottom ? 'sidepanel-connector-row--border-bottom' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <span className={`sidepanel-connector-dot sidepanel-connector-dot--${dotTone}`} />
      <span className="sidepanel-connector-name">{name}</span>
      {hasToggle ? (
        /* Toggle switch replaces status text + chevron */
        <div
          role="switch"
          aria-checked={isEnabled}
          aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${name}`}
          tabIndex={0}
          onClick={e => {
            e.stopPropagation();
            onToggle();
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggle();
            }
          }}
          style={{ marginLeft: 'auto', cursor: 'pointer' }}
          className={['create-issue-toggle', isEnabled ? 'create-issue-toggle--checked' : '']
            .filter(Boolean)
            .join(' ')}>
          <div className="create-issue-toggle-knob" />
        </div>
      ) : (
        <>
          <span className={`sidepanel-connector-status sidepanel-connector-status--${statusTone}`}>{status}</span>
          {showChevron ? (
            <Icon
              name="chevron-down"
              size="xs"
              className={
                chevronDirection === 'down'
                  ? 'sidepanel-connector-chevron'
                  : 'sidepanel-connector-chevron sidepanel-connector-chevron--collapsed'
              }
            />
          ) : null}
        </>
      )}
    </>
  );

  if (hasToggle) {
    /* When showing a toggle, the row itself is not clickable — only the toggle is */
    return <div className={`${baseClasses} sidepanel-connector-row--static`}>{inner}</div>;
  }

  return (
    <button
      type="button"
      className={[baseClasses, interactive ? 'sidepanel-connector-row--actionable' : 'sidepanel-connector-row--static']
        .filter(Boolean)
        .join(' ')}
      tabIndex={interactive ? 0 : -1}
      onClick={interactive ? onClick : undefined}>
      {inner}
    </button>
  );
};

export default ConnectorRow;
