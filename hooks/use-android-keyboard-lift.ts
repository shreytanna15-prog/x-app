import { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  type KeyboardEvent,
} from 'react-native';

/**
 * On Android 15+/edge-to-edge, `adjustResize` / `softwareKeyboardLayoutMode: "resize"`
 * often does not shrink the React root, so KeyboardAvoidingView cannot help.
 * Lift = how much of the screen is covered by the IME, derived from keyboard
 * frame metrics (not from padding the measured view, which would feedback-loop).
 */
function resolveKeyboardLift(coordinates: KeyboardEvent['endCoordinates']) {
  const screenHeight = Dimensions.get('screen').height;
  const coveredFromScreenY = Math.max(0, screenHeight - coordinates.screenY);
  // Some builds under-report `height` with edge-to-edge; screenY is the reliable edge.
  return Math.max(0, Math.round(Math.max(coordinates.height, coveredFromScreenY)));
}

export function useAndroidKeyboardLift() {
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const onShowOrChange = (event: KeyboardEvent) => {
      const next = resolveKeyboardLift(event.endCoordinates);
      // Some devices emit a zero frame during hide/show transitions; only
      // keyboardDidHide should clear the lift so we don't flicker to 0 mid-open.
      if (next <= 0) {
        return;
      }
      setLift((current) => (current === next ? current : next));
    };

    const onHide = () => {
      setLift(0);
    };

    const showSub = Keyboard.addListener('keyboardDidShow', onShowOrChange);
    const changeSub = Keyboard.addListener(
      'keyboardDidChangeFrame',
      onShowOrChange,
    );
    const hideSub = Keyboard.addListener('keyboardDidHide', onHide);

    return () => {
      showSub.remove();
      changeSub.remove();
      hideSub.remove();
    };
  }, []);

  return lift;
}
