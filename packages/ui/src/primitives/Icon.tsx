import type React from 'react';

type IconName =
  | 'edit'
  | 'trash'
  | 'check'
  | 'cross'
  | 'copy'
  | 'chevron-down'
  | 'moon'
  | 'sun'
  | 'settings'
  | 'plus'
  | 'minus'
  | 'warning'
  | 'circle'
  | 'refresh';

type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<IconSize, number> = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 };

const PATHS: Record<IconName, React.ReactNode> = {
  edit: (
    <path
      d="M4.75 19.25L9 18.25L18.2929 8.95711C18.6834 8.56658 18.6834 7.93342 18.2929 7.54289L16.4571 5.70711C16.0666 5.31658 15.4334 5.31658 15.0429 5.70711L5.75 15L4.75 19.25Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  trash: (
    <path
      d="M5.75 7.75L6.59115 17.4233C6.68102 18.4568 7.54622 19.25 8.58363 19.25H15.4164C16.4538 19.25 17.319 18.4568 17.4088 17.4233L18.25 7.75M9.75 7.5V6.75C9.75 5.64543 10.6454 4.75 11.75 4.75H12.25C13.3546 4.75 14.25 5.64543 14.25 6.75V7.5M4.75 7.75H19.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  check: (
    <path
      d="M5.75 12.75L9.25 16.25L18.25 7.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  cross: (
    <path
      d="M7.75 7.75L16.25 16.25M16.25 7.75L7.75 16.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  copy: (
    <path
      d="M15.25 4.75H17.25C18.3546 4.75 19.25 5.64543 19.25 6.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H8.75M15.25 4.75V6.25C15.25 6.80228 14.8023 7.25 14.25 7.25H9.75C9.19772 7.25 8.75 6.80228 8.75 6.25V4.75M15.25 4.75C15.25 3.64543 14.3546 2.75 13.25 2.75H10.75C9.64543 2.75 8.75 3.64543 8.75 4.75"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
  ),
  'chevron-down': (
    <path d="M20 9L12.707 16.293a1 1 0 01-1.414 0L4 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  ),
  moon: (
    <path
      d="M18.25 15.749C14.316 15.749 11.126 12.388 11.126 8.249C11.126 6.464 11.726 4.824 12.728 3.5C8.124 3.842 4.5 7.67 4.5 12.324C4.5 17.192 8.396 21.124 13.22 21.124C16.543 21.124 19.432 19.282 20.994 16.568C20.148 16.225 19.224 15.749 18.25 15.749Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="5.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12 1.75V2.775M12 21.225V22.25M4.752 4.752L5.477 5.477M18.523 18.523L19.248 19.248M1.75 12H2.775M21.225 12H22.25M19.248 4.752L18.523 5.477M5.477 18.523L4.752 19.248"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </>
  ),
  settings: (
    <>
      <path
        d="M7.878 5.21415L7.17474 5.05186C6.58003 4.91462 5.95657 5.09343 5.525 5.525C5.09343 5.95657 4.91462 6.58003 5.05186 7.17474L5.21415 7.878C5.40122 8.6886 5.06696 9.53036 4.37477 9.99182L3.51965 10.5619C3.03881 10.8825 2.75 11.4221 2.75 12C2.75 12.5779 3.03881 13.1175 3.51965 13.4381L4.37477 14.0082C5.06696 14.4696 5.40122 15.3114 5.21415 16.122L5.05186 16.8253C4.91462 17.42 5.09343 18.0434 5.525 18.475C5.95657 18.9066 6.58003 19.0854 7.17474 18.9481L7.878 18.7858C8.6886 18.5988 9.53036 18.933 9.99182 19.6252L10.5619 20.4804C10.8825 20.9612 11.4221 21.25 12 21.25C12.5779 21.25 13.1175 20.9612 13.4381 20.4804L14.0082 19.6252C14.4696 18.933 15.3114 18.5988 16.122 18.7858L16.8253 18.9481C17.42 19.0854 18.0434 18.9066 18.475 18.475C18.9066 18.0434 19.0854 17.42 18.9481 16.8253L18.7858 16.122C18.5988 15.3114 18.933 14.4696 19.6252 14.0082L20.4804 13.4381C20.9612 13.1175 21.25 12.5779 21.25 12C21.25 11.4221 20.9612 10.8825 20.4804 10.5619L19.6252 9.99182C18.933 9.53036 18.5988 8.6886 18.7858 7.878L18.9481 7.17473C19.0854 6.58003 18.9066 5.95657 18.475 5.525C18.0434 5.09343 17.42 4.91462 16.8253 5.05186L16.122 5.21415C15.3114 5.40122 14.4696 5.06696 14.0082 4.37477L13.4381 3.51965C13.1175 3.03881 12.5779 2.75 12 2.75C11.4221 2.75 10.8825 3.03881 10.5619 3.51965L9.99182 4.37477C9.53036 5.06696 8.6886 5.40122 7.878 5.21415Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M14.75 12C14.75 13.5188 13.5188 14.75 12 14.75C10.4812 14.75 9.25 13.5188 9.25 12C9.25 10.4812 10.4812 9.25 12 9.25C13.5188 9.25 14.75 10.4812 14.75 12Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </>
  ),
  plus: <path d="M12 4.75V19.25M4.75 12H19.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />,
  minus: <path d="M4.75 12H19.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />,
  warning: (
    <path
      d="M12 9.75V13.25M12 16.25V16.26M10.284 4.298L3.19 16.725C2.456 18.016 3.39 19.625 4.906 19.625H19.094C20.61 19.625 21.544 18.016 20.81 16.725L13.716 4.298C12.979 3.002 11.021 3.002 10.284 4.298Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  ),
  circle: <circle cx="12" cy="12" r="7.25" stroke="currentColor" strokeWidth="1.5" />,
  refresh: (
    <path
      d="M11.25 4.75h-4.5M4.75 9.25v-4.5M4.75 4.75A8.25 8.25 0 1 1 4 12"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
};

interface IconProps {
  name: IconName;
  size?: IconSize;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

const Icon = ({ name, size = 'sm', className, style, 'aria-label': ariaLabel }: IconProps) => {
  const px = SIZE_MAP[size];
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
      className={className}
      style={style}>
      {PATHS[name]}
    </svg>
  );
};

export type { IconName, IconSize, IconProps };
export { Icon };
