import { DarkTheme, type Theme } from 'expo-router';
import { Platform, type TextStyle } from 'react-native';

const palette = {
  black: '#000000',
  white: '#FFFFFF',
  background: '#000000',
  backgroundElevated: '#080808',
  surface: '#16181C',
  surfaceAlt: '#202327',
  card: '#000000',
  border: '#2F3336',
  borderStrong: '#3E4144',
  text: '#E7E9EA',
  textSecondary: '#71767B',
  textMuted: '#71767B',
  accent: '#1D9BF0',
  accentStrong: '#1A8CD8',
  accentSoft: 'rgba(29,155,240,0.16)',
  success: '#00BA7C',
  danger: '#F4212E',
  warning: '#FFD400',
  overlay: 'rgba(15,20,25,0.78)',
};

export const Colors = {
  light: {
    text: '#111827',
    background: '#F8FAFC',
    tint: palette.accent,
    icon: '#64748B',
    tabIconDefault: '#94A3B8',
    tabIconSelected: palette.accent,
    card: '#FFFFFF',
    border: '#E2E8F0',
    muted: '#64748B',
  },
  dark: {
    text: palette.text,
    background: palette.background,
    tint: palette.accent,
    icon: palette.textMuted,
    tabIconDefault: palette.textSecondary,
    tabIconSelected: palette.text,
    card: palette.card,
    border: palette.border,
    muted: palette.textMuted,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    serif: 'ui-serif',
    rounded: 'System',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    rounded: 'sans-serif-medium',
    mono: 'monospace',
  },
  web: {
    sans: "'SF Pro Display', 'Segoe UI', sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Display', 'Segoe UI', sans-serif",
    mono: "'SFMono-Regular', Consolas, monospace",
  },
});

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typeScale = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.8,
  } satisfies TextStyle,
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  } satisfies TextStyle,
  titleSm: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  } satisfies TextStyle,
  body: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '400',
  } satisfies TextStyle,
  bodyStrong: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  } satisfies TextStyle,
  subhead: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
  } satisfies TextStyle,
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    letterSpacing: 0.2,
  } satisfies TextStyle,
};

export const shadows = {
  card: Platform.select({
    ios: {},
    android: {},
    default: {},
  }),
  glow: Platform.select({
    ios: {
      shadowColor: palette.accent,
      shadowOpacity: 0.18,
      shadowOffset: { width: 0, height: 8 },
      shadowRadius: 18,
    },
    android: {
      elevation: 8,
    },
    default: {},
  }),
};

export const theme = {
  colors: palette,
  spacing,
  radius,
  typeScale,
  shadows,
  maxWidth: 760,
};

export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.accent,
    background: palette.background,
    card: palette.background,
    text: palette.text,
    border: palette.border,
    notification: palette.danger,
  },
};
