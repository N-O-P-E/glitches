import type { Config } from 'tailwindcss';

export default {
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: 'var(--nope-bg)',
          secondary: 'var(--nope-bg-secondary)',
          tertiary: 'var(--nope-bg-tertiary)',
        },
        border: {
          DEFAULT: 'var(--nope-border)',
          hover: 'var(--nope-border-hover)',
        },
        text: {
          primary: 'var(--nope-text-primary)',
          secondary: 'var(--nope-text-secondary)',
          tertiary: 'var(--nope-text-tertiary)',
        },
        accent: {
          DEFAULT: 'var(--nope-accent)',
          5: 'var(--nope-accent-5)',
          10: 'var(--nope-accent-10)',
          15: 'var(--nope-accent-15)',
          25: 'var(--nope-accent-25)',
          50: 'var(--nope-accent-50)',
          secondary: 'var(--nope-accent-secondary)',
          'secondary-10': 'var(--nope-accent-secondary-10)',
          'secondary-15': 'var(--nope-accent-secondary-15)',
          blue: 'var(--nope-accent-blue)',
          green: 'var(--nope-accent-green)',
          'green-10': 'var(--nope-accent-green-10)',
          purple: 'var(--nope-accent-purple)',
          orange: 'var(--nope-accent-orange)',
          red: 'var(--nope-accent-red)',
          'red-10': 'var(--nope-accent-red-10)',
          'red-40': 'var(--nope-accent-red-40)',
        },
      },
      fontFamily: {
        sans: 'var(--nope-font-sans)',
        mono: 'var(--nope-font-mono)',
      },
      fontSize: {
        micro: ['var(--nope-text-micro)', { lineHeight: '1' }],
        xxs: ['var(--nope-text-xxs)', { lineHeight: '1.5' }],
      },
      borderRadius: {
        sm: 'var(--nope-radius-sm)',
        md: 'var(--nope-radius-md)',
        lg: 'var(--nope-radius-lg)',
        xl: 'var(--nope-radius-xl)',
        '2xl': 'var(--nope-radius-2xl)',
        full: 'var(--nope-radius-full)',
        card: 'var(--nope-card-radius)',
      },
      spacing: {
        xs: 'var(--nope-space-xs)',
        sm: 'var(--nope-space-sm)',
        md: 'var(--nope-space-md)',
        lg: 'var(--nope-space-lg)',
        xl: 'var(--nope-space-xl)',
        '2xl': 'var(--nope-space-2xl)',
        '3xl': 'var(--nope-space-3xl)',
      },
      transitionDuration: {
        fast: 'var(--nope-duration-fast)',
        normal: 'var(--nope-duration-normal)',
        slow: 'var(--nope-duration-slow)',
        slower: 'var(--nope-duration-slower)',
        slowest: 'var(--nope-duration-slowest)',
      },
      transitionTimingFunction: {
        'out-sine': 'var(--nope-ease-out-sine)',
        'out-quad': 'var(--nope-ease-out-quad)',
        'out-cubic': 'var(--nope-ease-out-cubic)',
        'out-quart': 'var(--nope-ease-out-quart)',
        'out-quint': 'var(--nope-ease-out-quint)',
        'out-expo': 'var(--nope-ease-out-expo)',
        'out-circ': 'var(--nope-ease-out-circ)',
        'out-back': 'var(--nope-ease-out-back)',
        'in-out-cubic': 'var(--nope-ease-in-out-cubic)',
        'in-out-quart': 'var(--nope-ease-in-out-quart)',
      },
    },
  },
  plugins: [],
} as Omit<Config, 'content'>;
