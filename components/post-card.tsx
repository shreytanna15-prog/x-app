import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { theme } from "@/constants/theme";
import { usersById } from "@/mock/data";
import type { Post } from "@/types/posts";

import { upsertDirectThread } from "@/lib/messaging";
import { togglePostRepost, repostWithComment } from "@/lib/posts";
import { ActionBar } from "./action-bar";
import { Avatar } from "./avatar";
import { PostOptionsModal } from "./post-options-modal";
import { RepostModal } from "./repost-modal";
import { SharePostPickerModal } from "./share-post-picker-modal";

type PostCardProps = {
  post: Post;
  index?: number;
  onPress?: () => void;
  onCommentPress?: () => void;
};

export function PostCard({
  post,
  index = 0,
  onPress,
  onCommentPress,
}: PostCardProps) {
  const router = useRouter();
  const [sharePickerVisible, setSharePickerVisible] = useState(false);
  const [repostModalVisible, setRepostModalVisible] = useState(false);
  const [optionsModalVisible, setOptionsModalVisible] = useState(false);
  const [isHated, setIsHated] = useState(Boolean(post.hated));

  async function handleRepost(comment: string) {
    if (comment.trim()) {
      await repostWithComment(post.id, comment.trim());
    } else {
      await togglePostRepost(post.id);
    }
  }

  const authorId = post.author?.id ?? post.userId;
  const fallbackUser = usersById[post.userId];
  const user = {
    name: post.author?.name ?? fallbackUser?.name ?? "Unknown user",
    handle: post.author?.handle ?? fallbackUser?.handle ?? "@unknown",
    avatar: post.author?.avatar ?? fallbackUser?.avatar ?? "",
    verified: post.author?.verified ?? fallbackUser?.verified ?? false,
  };

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 6) * 45).duration(320)}
      style={styles.card}
    >
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
      >
        <Pressable
          onPress={() =>
            router.push({ pathname: "/profile/[id]", params: { id: authorId } })
          }
          hitSlop={8}
          style={({ pressed }) => [pressed && styles.identityPressed]}
        >
          <Avatar uri={user.avatar} size={32} label={user.name} />
        </Pressable>
        <View style={styles.body}>
          <View style={styles.metaRow}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/profile/[id]",
                  params: { id: authorId },
                })
              }
              hitSlop={8}
              style={({ pressed }) => [
                styles.identityRow,
                pressed && styles.identityPressed,
              ]}
            >
              <Text style={styles.name}>{user.name}</Text>
              {user.verified ? (
                <View style={styles.verifiedBadge}>
                  <Ionicons
                    name="checkmark"
                    size={9}
                    color={theme.colors.white}
                  />
                </View>
              ) : null}
              <Text
                style={styles.handle}
              >{`${user.handle} . ${post.timestamp}`}</Text>
            </Pressable>
            <Pressable
              hitSlop={12}
              onPress={(e) => {
                e.stopPropagation();
                setOptionsModalVisible(true);
              }}
              style={({ pressed }) => [
                styles.optionsButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="ellipsis-horizontal"
                size={16}
                color={isHated ? theme.colors.danger : theme.colors.textMuted}
              />
            </Pressable>
          </View>

          {post.replyTo ? (
            <Text style={styles.replying}>Replying to this thread</Text>
          ) : null}

          {post.content ? (
            <Text style={styles.content}>{post.content}</Text>
          ) : null}

          {post.image ? (
            <Image
              source={post.image}
              contentFit="cover"
              style={styles.image}
            />
          ) : null}

          <ActionBar
            postId={post.id}
            likes={post.likes}
            comments={post.comments}
            shares={post.shares}
            initiallyLiked={post.liked}
            initiallyReposted={post.reposted}
            repostCount={post.repostCount}
            onCommentPress={onCommentPress ?? onPress}
            onChatPress={async () => {
              try {
                const threadId = await upsertDirectThread(post.userId);
                router.push({
                  pathname: "/messages/[id]",
                  params: { id: threadId },
                });
              } catch (error) {
                console.error("Failed to start chat:", error);
              }
            }}
            onSharePress={() => setSharePickerVisible(true)}
            onRepostPress={() => setRepostModalVisible(true)}
          />
        </View>
      </Pressable>

      <SharePostPickerModal
        visible={sharePickerVisible}
        post={post}
        onClose={() => setSharePickerVisible(false)}
      />

      <RepostModal
        visible={repostModalVisible}
        post={post}
        onClose={() => setRepostModalVisible(false)}
        onRepost={handleRepost}
      />

      <PostOptionsModal
        visible={optionsModalVisible}
        post={{ ...post, hated: isHated }}
        onClose={() => setOptionsModalVisible(false)}
        onHateToggled={(hated) => setIsHated(hated)}
      />

      <View style={styles.separator} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.background,
  },
  separator: {
    height: 1,
    backgroundColor: theme.colors.border,
  },
  pressable: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: theme.spacing.md,
    paddingTop: 10,
    paddingBottom: 8,
  },
  pressed: {
    opacity: 0.88,
    backgroundColor: "rgba(255,255,255,0.02)",
  },
  identityPressed: {
    opacity: 0.75,
  },
  body: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: theme.spacing.sm,
  },
  identityRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  name: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: theme.colors.text,
  },
  handle: {
    fontSize: 13,
    lineHeight: 17,
    color: theme.colors.textMuted,
  },
  verifiedBadge: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.accent,
  },
  replying: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
    color: theme.colors.accent,
  },
  content: {
    fontSize: 14,
    lineHeight: 19,
    color: theme.colors.text,
  },
  image: {
    width: "100%",
    height: 200,
    borderRadius: theme.radius.md,
    marginTop: 2,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  optionsButton: {
    padding: 4,
    borderRadius: 12,
  },
});
