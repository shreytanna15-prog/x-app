import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { theme } from "@/constants/theme";
import { togglePostLike } from "@/lib/posts";

type ActionBarProps = {
  postId?: string;
  likes: number;
  comments: number;
  shares: number;
  initiallyLiked?: boolean;
  initiallyReposted?: boolean;
  repostCount?: number;
  onCommentPress?: () => void;
  onChatPress?: () => void;
  onSharePress?: () => void;
  onRepostPress?: () => void;
};

export function ActionBar({
  postId,
  likes,
  comments,
  shares,
  initiallyLiked = false,
  initiallyReposted = false,
  repostCount = 0,
  onCommentPress,
  onChatPress,
  onSharePress,
  onRepostPress,
}: ActionBarProps) {
  const [liked, setLiked] = useState(initiallyLiked);
  const [likeCount, setLikeCount] = useState(likes);
  const [reposted, setReposted] = useState(initiallyReposted);
  const [repostCountState, setRepostCountState] = useState(repostCount);
  const [isSubmittingLike, setIsSubmittingLike] = useState(false);
  const likeScale = useSharedValue(1);
  const estimatedViews = Math.max(
    likeCount * 82 + comments * 24 + shares * 140,
    likeCount + comments + shares,
  );

  const likeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: likeScale.value }],
  }));

  useEffect(() => {
    setLiked(initiallyLiked);
    setLikeCount(likes);
    setReposted(initiallyReposted);
    setRepostCountState(repostCount);
  }, [initiallyLiked, likes, initiallyReposted, repostCount]);

  const handleLike = async () => {
    if (isSubmittingLike) {
      return;
    }

    void Haptics.selectionAsync();
    likeScale.value = withSequence(
      withTiming(1.18, { duration: 110 }),
      withSpring(1),
    );

    const nextLiked = !liked;
    const nextLikeCount = likeCount + (nextLiked ? 1 : -1);
    setLiked(nextLiked);
    setLikeCount(nextLikeCount);

    if (!postId) {
      return;
    }

    setIsSubmittingLike(true);

    try {
      const refreshedLikeCount = await togglePostLike(postId, nextLiked);
      setLikeCount(refreshedLikeCount);
    } catch (error) {
      setLiked(liked);
      setLikeCount(likeCount);
      Alert.alert(
        "Like unavailable",
        error instanceof Error
          ? error.message
          : "Unable to update your like right now.",
      );
    } finally {
      setIsSubmittingLike(false);
    }
  };

  return (
    <View style={styles.row}>
      <ActionButton
        icon="chatbubble-outline"
        color={theme.colors.textSecondary}
        label={formatMetric(comments)}
        onPress={onCommentPress}
      />
      <ActionButton
        icon={reposted ? "repeat" : "repeat-outline"}
        color={reposted ? theme.colors.accent : theme.colors.textSecondary}
        label={formatMetric(repostCountState)}
        onPress={onRepostPress}
      />
      <Animated.View style={likeStyle}>
        <ActionButton
          icon={liked ? "heart" : "heart-outline"}
          color={liked ? theme.colors.danger : theme.colors.textSecondary}
          label={formatMetric(likeCount)}
          onPress={handleLike}
          disabled={isSubmittingLike}
        />
      </Animated.View>
      <ActionButton
        icon="stats-chart-outline"
        color={theme.colors.textSecondary}
        label={formatMetric(estimatedViews)}
      />
      <ActionButton
        icon="chatbox-ellipses-outline"
        color={theme.colors.textSecondary}
        onPress={onChatPress}
      />
      <ActionButton
        icon="share-outline"
        color={theme.colors.textSecondary}
        onPress={onSharePress}
      />
    </View>
  );
}

type ActionButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  label?: string;
  onPress?: () => void;
  disabled?: boolean;
};

function ActionButton({
  icon,
  color,
  label,
  onPress,
  disabled,
}: ActionButtonProps) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        disabled && styles.actionButtonDisabled,
        pressed && !disabled && styles.actionButtonPressed,
      ]}
    >
      <Ionicons name={icon} size={15} color={color} />
      {label ? (
        <Text style={[styles.actionLabel, { color }]}>{label}</Text>
      ) : null}
    </Pressable>
  );
}

function formatMetric(value: number) {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(value % 1000000 === 0 ? 0 : 1)}M`;
  }

  if (value >= 1000) {
    return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}K`;
  }

  return `${value}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
    gap: 4,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 1,
  },
  actionButtonPressed: {
    opacity: 0.62,
  },
  actionButtonDisabled: {
    opacity: 0.62,
  },
  actionLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
  },
});
