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
  borderTop?: boolean;
  borderBottom?: boolean;
  interactive?: boolean;
  onClick?: () => void;
}

const ConnectorRow = ({
  name,
  status,
  dotTone,
  statusTone,
  chevronDirection,
  borderTop = false,
  borderBottom = false,
  interactive = true,
  onClick,
}: ConnectorRowProps) => (
  <button
    type="button"
    className={[
      'sidepanel-connector-row',
      interactive ? 'sidepanel-connector-row--actionable' : 'sidepanel-connector-row--static',
      borderTop ? 'sidepanel-connector-row--border-top' : '',
      borderBottom ? 'sidepanel-connector-row--border-bottom' : '',
    ]
      .filter(Boolean)
      .join(' ')}
    tabIndex={interactive ? 0 : -1}
    onClick={interactive ? onClick : undefined}>
    <span className={`sidepanel-connector-dot sidepanel-connector-dot--${dotTone}`} />
    <span className="sidepanel-connector-name">{name}</span>
    <span className={`sidepanel-connector-status sidepanel-connector-status--${statusTone}`}>{status}</span>
    <Icon
      name="chevron-down"
      size="xs"
      className={
        chevronDirection === 'down'
          ? 'sidepanel-connector-chevron'
          : 'sidepanel-connector-chevron sidepanel-connector-chevron--collapsed'
      }
    />
  </button>
);

export default ConnectorRow;
