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
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9 20C10.7956 20 12.25 18.5456 12.25 16.75C12.25 14.9544 10.7956 13.5 9 13.5C7.20438 13.5 5.75 14.9544 5.75 16.75C5.75 18.5456 7.20438 20 9 20Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M15 10.5C16.7956 10.5 18.25 9.04562 18.25 7.25C18.25 5.45438 16.7956 4 15 4C13.2044 4 11.75 5.45438 11.75 7.25C11.75 9.04562 13.2044 10.5 15 10.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      <path d="M11.5 7.25H3.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M5.5 16.75H3.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M20.25 7.25H18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
      <path d="M20.25 16.75H12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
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
