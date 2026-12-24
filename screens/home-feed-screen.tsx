import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Avatar } from "@/components/avatar";
import { ChatIsland } from "@/components/chat-island";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { PostCard } from "@/components/post-card";
import { ScreenShell } from "@/components/screen-shell";
import { SegmentedControl } from "@/components/segmented-control";
import { theme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useTabBarSpacing } from "@/hooks/use-tab-bar-spacing";
import {
  fetchFeedPosts,
  fetchFollowingUserIds,
  subscribeToPosts,
  unsubscribePostChannel,
} from "@/lib/posts";
import { currentUserId, usersById } from "@/mock/data";
import type { Post } from "@/types/posts";

const FEED_TABS = ["For you", "Following"];

export default function HomeFeedScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const currentUser = usersById[currentUserId];
  const viewer = {
    avatar: profile?.avatar_path ?? currentUser.avatar,
    name: profile?.full_name ?? currentUser.name,
  };
  const [selectedTab, setSelectedTab] = useState(FEED_TABS[0]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [followingUserIds, setFollowingUserIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [followingErrorMessage, setFollowingErrorMessage] = useState<
    string | null
  >(null);
  const { contentBottomPadding, floatingActionBottom } = useTabBarSpacing();
  const hasLoadedRef = useRef(false);

  const loadPosts = useCallback(async (showRefreshIndicator = false) => {
    if (!hasLoadedRef.current) {
      setIsLoading(true);
    }

    if (showRefreshIndicator) {
      setRefreshing(true);
    }

    try {
      const [postsResult, followingResult] = await Promise.allSettled([
        fetchFeedPosts(),
        fetchFollowingUserIds(),
      ]);

      if (postsResult.status === "fulfilled") {
        setPosts(postsResult.value);
        setErrorMessage(null);
      } else {
        const nextError =
          postsResult.reason instanceof Error
            ? postsResult.reason.message
            : "Unable to load posts right now.";
        setErrorMessage(nextError);
      }

      if (followingResult.status === "fulfilled") {
        setFollowingUserIds(followingResult.value);
        setFollowingErrorMessage(null);
      } else {
        const nextError =
          followingResult.reason instanceof Error
            ? followingResult.reason.message
            : "Unable to load who you follow right now.";
        setFollowingUserIds([]);
        setFollowingErrorMessage(nextError);
      }
    } finally {
      hasLoadedRef.current = true;
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  const visiblePosts = useMemo(() => {
    if (selectedTab === "Following") {
      const followingSet = new Set(followingUserIds);
      return posts.filter((post) => followingSet.has(post.userId));
    }

    return posts;
  }, [followingUserIds, posts, selectedTab]);

  const followingCount = followingUserIds.length;
  const isFollowingTab = selectedTab === "Following";

  const handleRefresh = () => {
    void loadPosts(true);
  };

  useEffect(() => {
    void loadPosts(true);

    const channel = subscribeToPosts(() => {
      void loadPosts(false);
    });

    return () => {
      unsubscribePostChannel(channel);
    };
  }, [loadPosts]);

  useFocusEffect(
    useCallback(() => {
      if (hasLoadedRef.current) {
        void loadPosts(false);
      }
    }, [loadPosts]),
  );

  return (
    <ScreenShell edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.push("/profile")}
            style={styles.avatarButton}
          >
            <Avatar uri={viewer.avatar} label={viewer.name} size={28} />
          </Pressable>
          <View style={styles.headerRight}>
            <Pressable
              style={({ pressed }) => [
                styles.headerIcon,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="ellipsis-vertical"
                size={16}
                color={theme.colors.text}
              />
            </Pressable>
          </View>
        </View>

        <SegmentedControl
          items={FEED_TABS}
          selected={selectedTab}
          onChange={setSelectedTab}
        />

        {isLoading ? (
          <FeedSkeleton bottomPadding={contentBottomPadding} />
        ) : (
          <FlatList
            data={visiblePosts}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: contentBottomPadding }}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={6}
            removeClippedSubviews={Platform.OS === "android"}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.accent}
                progressBackgroundColor={theme.colors.surface}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {errorMessage && !isFollowingTab
                    ? "Feed unavailable"
                    : isFollowingTab && followingErrorMessage
                      ? "Unable to load follows"
                      : isFollowingTab && followingCount === 0
                        ? "Follow people to build your feed"
                        : isFollowingTab
                          ? "No posts from people you follow"
                          : "No posts yet"}
                </Text>
                <Text style={styles.emptyBody}>
                  {errorMessage && !isFollowingTab
                    ? errorMessage
                    : isFollowingTab && followingErrorMessage
                      ? followingErrorMessage
                      : isFollowingTab && followingCount === 0
                        ? "You are not following anyone yet. Follow people from their profile to see their posts here."
                        : isFollowingTab
                          ? "New posts from accounts you follow will appear here."
                          : "Create the first post from the compose button and it will appear here."}
                </Text>
              </View>
            }
            ListFooterComponent={<View style={styles.footerSpacer} />}
            renderItem={({ item, index }) => (
              <PostCard
                post={item}
                index={index}
                onPress={() =>
                  router.push({
                    pathname: "/post/[id]",
                    params: { id: item.id },
                  })
                }
              />
            )}
          />
        )}

        <Pressable
          onPress={() => router.push("/create-post")}
          style={({ pressed }) => [
            styles.composeButton,
            { bottom: floatingActionBottom },
            pressed && styles.composeButtonPressed,
          ]}
        >
          <Ionicons name="add" size={24} color={theme.colors.white} />
        </Pressable>

        <ChatIsland bottom={floatingActionBottom} />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.md,
    paddingTop: 2,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  avatarButton: {
    width: 30,
    alignItems: "flex-start",
  },
  logo: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
    fontWeight: "800",
  },
  headerRight: {
    width: 112,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: theme.spacing.sm,
  },
  upgrade: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  headerIcon: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  footerSpacer: {
    height: 12,
  },
  emptyState: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: theme.colors.text,
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  composeButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    position: "absolute",
    right: theme.spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  composeButtonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }],
  },
  pressed: {
    opacity: 0.72,
  },
});
