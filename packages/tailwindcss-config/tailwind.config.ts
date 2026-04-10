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
          secondary: 'var(--nope-accent-secondary)',
          blue: 'var(--nope-accent-blue)',
          green: 'var(--nope-accent-green)',
          purple: 'var(--nope-accent-purple)',
          orange: 'var(--nope-accent-orange)',
          red: 'var(--nope-accent-red)',
        },
      },
      fontFamily: {
        sans: 'var(--nope-font-sans)',
        mono: 'var(--nope-font-mono)',
      },
      borderRadius: {
        sm: 'var(--nope-radius-sm)',
        md: 'var(--nope-radius-md)',
        lg: 'var(--nope-radius-lg)',
        xl: 'var(--nope-radius-xl)',
        full: 'var(--nope-radius-full)',
      },
      spacing: {
        xs: 'var(--nope-space-xs)',
        sm: 'var(--nope-space-sm)',
        md: 'var(--nope-space-md)',
        lg: 'var(--nope-space-lg)',
        xl: 'var(--nope-space-xl)',
      },
    },
  },
  plugins: [],
} as Omit<Config, 'content'>;
