import { useBottomTabBarHeight } from 'expo-router/build/react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { theme } from '@/constants/theme';

const TAB_BAR_CONTENT_HEIGHT = Platform.OS === 'ios' ? 62 : 56;
const MIN_TAB_BAR_INSET = Platform.OS === 'ios' ? 24 : 10;

export function useTabBarSpacing() {
  const tabBarHeight = useBottomTabBarHeight();
  const { bottom } = useSafeAreaInsets();
  const tabBarInset = Math.max(bottom, MIN_TAB_BAR_INSET);
  const resolvedTabBarHeight =
    tabBarHeight > 0 ? tabBarHeight : TAB_BAR_CONTENT_HEIGHT + tabBarInset;
  const contentBottomPadding = resolvedTabBarHeight + theme.spacing.md;
  const floatingActionBottom = resolvedTabBarHeight + theme.spacing.sm;

  return {
    contentBottomPadding,
    floatingActionBottom,
    tabBarHeight: resolvedTabBarHeight,
    bottomInset: bottom,
  };
}
