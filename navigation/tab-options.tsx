import { Platform, StyleSheet, type ViewStyle } from 'react-native';

import { theme } from '@/constants/theme';

export const tabIconMap = {
  index: {
    inactive: 'home-outline',
    active: 'home',
  },
  messages: {
    inactive: 'mail-outline',
    active: 'mail',
  },
  spaces: {
    inactive: 'radio-outline',
    active: 'radio',
  },
  profile: {
    inactive: 'person-outline',
    active: 'person',
  },
} as const;

const minTabBarPaddingBottom = Platform.OS === 'ios' ? 24 : 10;
const tabBarBaseHeight = Platform.OS === 'ios' ? 62 : 56;

export function getTabBarStyle(bottomInset: number): ViewStyle {
  const paddingBottom = Math.max(bottomInset, minTabBarPaddingBottom);

  return {
    position: 'absolute',
    height: tabBarBaseHeight + paddingBottom,
    paddingTop: 8,
    paddingBottom,
    backgroundColor: theme.colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    elevation: 0,
  };
}

export const tabBarBaseOptions = {
  headerShown: false,
  tabBarShowLabel: false,
  tabBarActiveTintColor: theme.colors.text,
  tabBarInactiveTintColor: theme.colors.textSecondary,
  tabBarStyle: getTabBarStyle(0),
  tabBarItemStyle: {
    paddingVertical: 2,
  },
  sceneStyle: {
    backgroundColor: theme.colors.background,
  },
};
