import { Platform } from 'react-native';
import {
  initialWindowMetrics,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

/**
 * Material / Android default navigation-bar height.
 * Used only when safe-area reports 0 (common edge-to-edge quirk) so content
 * is not drawn under the system nav bar.
 */
const ANDROID_NAV_BAR_FALLBACK = 48;

export function useSafeBottomInset(extra = 0) {
  const { bottom } = useSafeAreaInsets();
  const initialBottom = initialWindowMetrics?.insets.bottom ?? 0;
  const reported = Math.max(bottom, initialBottom);

  const resolved =
    reported > 0
      ? reported
      : Platform.OS === 'android'
        ? ANDROID_NAV_BAR_FALLBACK
        : 0;

  return resolved + extra;
}
