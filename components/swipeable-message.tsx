import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { theme } from "@/constants/theme";

const SWIPE_THRESHOLD = 52;
const MAX_SWIPE = 68;

type SwipeableMessageProps = {
  children: ReactNode;
  onReply: () => void;
  onLongPress?: () => void;
  enableReplySwipe?: boolean;
  isOwn?: boolean;
};

export function SwipeableMessage({
  children,
  onReply,
  onLongPress,
  enableReplySwipe = true,
  isOwn = false,
}: SwipeableMessageProps) {
  const translateX = useSharedValue(0);
  const hasTriggered = useSharedValue(false);

  function triggerReply() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onReply();
  }

  function triggerLongPress() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLongPress?.();
  }

  const longPress = Gesture.LongPress()
    .enabled(!!onLongPress)
    .minDuration(450)
    .onStart(() => {
      runOnJS(triggerLongPress)();
    });

  const pan = Gesture.Pan()
    .enabled(enableReplySwipe)
    .activeOffsetX(12)
    .failOffsetY([-18, 18])
    .onUpdate((event) => {
      if (event.translationX <= 0) {
        translateX.value = 0;
        hasTriggered.value = false;
        return;
      }

      translateX.value = Math.min(event.translationX, MAX_SWIPE);

      if (translateX.value >= SWIPE_THRESHOLD && !hasTriggered.value) {
        hasTriggered.value = true;
        runOnJS(triggerReply)();
      }
    })
    .onEnd(() => {
      translateX.value = withSpring(0, {
        damping: 18,
        stiffness: 220,
      });
      hasTriggered.value = false;
    });

  const composedGesture = Gesture.Simultaneous(longPress, pan);

  const messageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const iconStyle = useAnimatedStyle(() => {
    const progress = Math.min(translateX.value / SWIPE_THRESHOLD, 1);

    return {
      opacity: progress,
      transform: [{ scale: 0.7 + progress * 0.3 }],
    };
  });

  return (
    <View style={styles.row}>
      <Animated.View
        style={[
          styles.replyIconWrap,
          isOwn ? styles.replyIconWrapOwn : styles.replyIconWrapOther,
          iconStyle,
        ]}
      >
        <Ionicons
          name="arrow-undo"
          size={16}
          color={theme.colors.white}
        />
      </Animated.View>

      <GestureDetector gesture={composedGesture}>
        <Animated.View style={[styles.messageWrap, messageStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: "relative",
    justifyContent: "center",
  },
  messageWrap: {
    width: "100%",
  },
  replyIconWrap: {
    position: "absolute",
    left: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  replyIconWrapOwn: {
    backgroundColor: theme.colors.success,
  },
  replyIconWrapOther: {
    backgroundColor: theme.colors.accent,
  },
});
