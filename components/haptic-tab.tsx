import { PlatformPressable } from 'expo-router/react-navigation';
import * as Haptics from 'expo-haptics';

// biome-ignore lint/suspicious/noExplicitAny: wrapper must accept both expo-router and react-navigation tab button props across SDK upgrades.
export function HapticTab(props: any) {
  return (
    <PlatformPressable
      {...props}
      onPressIn={(ev) => {
        if (process.env.EXPO_OS === 'ios') {
          // Add a soft haptic feedback when pressing down on the tabs.
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
    />
  );
}
