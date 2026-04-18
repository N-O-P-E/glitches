export interface OverlayTheme {
  accent: string;
  accentLight: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  drawDefault: string;
  textTertiary?: string;
  interactionHover?: string;
}

export const OVERLAY_THEMES: Record<string, OverlayTheme> = {
  'ask-phill': {
    accent: '#D8CCB5',
    accentLight: 'rgba(216,204,181,0.2)',
    surface: '#1C1C1C',
    textPrimary: '#FAF8F7',
    textSecondary: 'rgba(250,248,247,0.5)',
    border: 'rgba(255,255,255,0.1)',
    drawDefault: '#FAF8F7',
    textTertiary: 'rgba(250,248,247,0.35)',
    interactionHover: 'rgba(255,255,255,0.08)',
  },
  strix: {
    accent: '#FFDB32',
    accentLight: 'rgba(255,219,50,0.15)',
    surface: '#222222',
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255,255,255,0.55)',
    border: 'rgba(255,255,255,0.1)',
    drawDefault: '#FFFFFF',
    textTertiary: 'rgba(255,255,255,0.38)',
    interactionHover: 'rgba(255,255,255,0.08)',
  },
};

export const DEFAULT_OVERLAY_THEME_DARK: OverlayTheme = {
  accent: '#5b6cf7',
  accentLight: 'rgba(91, 108, 247, 0.12)',
  surface: '#0a0a0a',
  textPrimary: '#ededed',
  textSecondary: '#888888',
  border: '#1a1a1a',
  drawDefault: '#000000',
  textTertiary: '#666666',
  interactionHover: 'rgba(255, 255, 255, 0.08)',
};

export const DEFAULT_OVERLAY_THEME_LIGHT: OverlayTheme = {
  accent: '#5b6cf7',
  accentLight: 'rgba(91, 108, 247, 0.1)',
  surface: '#fafafa',
  textPrimary: '#171717',
  textSecondary: '#525252',
  border: '#e5e5e5',
  drawDefault: '#FFFFFF',
  textTertiary: '#a3a3a3',
  interactionHover: 'rgba(0, 0, 0, 0.06)',
};

export const resolveOverlayTheme = (themeId?: string, baseTheme: 'dark' | 'light' = 'dark'): OverlayTheme => {
  if (themeId && themeId !== 'default' && OVERLAY_THEMES[themeId]) {
    return OVERLAY_THEMES[themeId];
  }
  return baseTheme === 'light' ? DEFAULT_OVERLAY_THEME_LIGHT : DEFAULT_OVERLAY_THEME_DARK;
};
