import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Avatar } from "@/components/avatar";
import { PostCard } from "@/components/post-card";
import { ScreenShell } from "@/components/screen-shell";
import { theme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { toggleFollow, upsertDirectThread } from "@/lib/messaging";
import { fetchPostsByUserId } from "@/lib/posts";
import { supabase } from "@/lib/supabase";
import type { Post } from "@/types/posts";

type PublicProfile = {
  id: string;
  full_name: string;
  username: string;
  avatar_path: string | null;
  bio: string | null;
  created_at: string;
};

const joinedFormatter = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
});

function normalizeRouteId(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

export default function PublicProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const targetUserId = normalizeRouteId(id);
  const { profile: viewerProfile } = useAuth();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const [isOpeningMessage, setIsOpeningMessage] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isOwnProfile = useMemo(
    () => Boolean(targetUserId && viewerProfile?.id === targetUserId),
    [targetUserId, viewerProfile?.id],
  );

  const loadProfile = useCallback(async () => {
    if (!targetUserId) {
      setIsLoading(false);
      setFeedback("Profile not found.");
      return;
    }

    setIsLoading(true);

    try {
      const [profileResult, followingResult, followersResult, relationResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, username, avatar_path, bio, created_at")
            .eq("id", targetUserId)
            .maybeSingle(),
          supabase
            .from("follows")
            .select("following_id", { count: "exact", head: true })
            .eq("follower_id", targetUserId),
          supabase
            .from("follows")
            .select("follower_id", { count: "exact", head: true })
            .eq("following_id", targetUserId),
          viewerProfile?.id
            ? supabase
                .from("follows")
                .select("follower_id")
                .eq("follower_id", viewerProfile.id)
                .eq("following_id", targetUserId)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

      if (profileResult.error) {
        throw profileResult.error;
      }

      if (followingResult.error) {
        throw followingResult.error;
      }

      if (followersResult.error) {
        throw followersResult.error;
      }

      if (relationResult.error) {
        throw relationResult.error;
      }

      if (!profileResult.data) {
        setProfile(null);
        setFeedback("This profile is unavailable.");
      } else {
        setProfile(profileResult.data as PublicProfile);
        setFeedback(null);
      }

      setFollowing(followingResult.count ?? 0);
      setFollowers(followersResult.count ?? 0);
      setIsFollowing(Boolean(relationResult.data));
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to load profile right now.",
      );
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  }, [targetUserId, viewerProfile?.id]);

  const loadPosts = useCallback(async () => {
    if (!targetUserId) {
      setPosts([]);
      setIsLoadingPosts(false);
      return;
    }

    setIsLoadingPosts(true);

    try {
      const userPosts = await fetchPostsByUserId(targetUserId);
      setPosts(userPosts);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to load this user's posts right now.",
      );
      setPosts([]);
    } finally {
      setIsLoadingPosts(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleToggleFollow = async () => {
    if (!profile || isOwnProfile || isTogglingFollow) {
      return;
    }

    setIsTogglingFollow(true);

    try {
      await toggleFollow(profile.id, !isFollowing);
      setIsFollowing((value) => !value);
      setFollowers((value) => Math.max(0, value + (isFollowing ? -1 : 1)));
      setFeedback(null);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to update follow status.",
      );
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleOpenMessage = async () => {
    if (!profile || isOwnProfile || isOpeningMessage) {
      return;
    }

    setIsOpeningMessage(true);

    try {
      const threadId = await upsertDirectThread(profile.id);
      router.push({ pathname: "/messages/[id]", params: { id: threadId } });
    } catch (error) {
      console.error("Message thread error:", error);
      const errorMsg =
        error instanceof Error
          ? error.message
          : "Unable to open this conversation.";
      setFeedback(errorMsg);
      setIsOpeningMessage(false);
    }
  };

  const joinedLabel = profile?.created_at
    ? `Joined ${joinedFormatter.format(new Date(profile.created_at))}`
    : null;

  return (
    <ScreenShell edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.headerSpacer} />
        </View>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={theme.colors.accent} />
            <Text style={styles.loadingText}>Loading profile...</Text>
          </View>
        ) : profile ? (
          <View style={styles.card}>
            <View style={styles.identityRow}>
              <Avatar
                uri={profile.avatar_path ?? ""}
                label={profile.full_name}
                size={86}
              />
              <View style={styles.identityCopy}>
                <Text style={styles.name}>{profile.full_name}</Text>
                <Text style={styles.handle}>@{profile.username}</Text>
                {joinedLabel ? (
                  <Text style={styles.joined}>{joinedLabel}</Text>
                ) : null}
              </View>
            </View>

            <Text style={styles.bio}>
              {profile.bio ??
                "No bio yet. Follow to stay updated with new posts."}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statBlock}>
                <Text style={styles.statValue}>{following}</Text>
                <Text style={styles.statLabel}>Following</Text>
              </View>
              <View style={styles.statBlock}>
                <Text style={styles.statValue}>{followers}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
            </View>

            {isOwnProfile ? (
              <Pressable
                onPress={() => router.replace("/profile")}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryButtonLabel}>Open my profile</Text>
              </Pressable>
            ) : (
              <View style={styles.buttonRow}>
                <Pressable
                  onPress={handleOpenMessage}
                  disabled={isOpeningMessage}
                  style={({ pressed }) => [
                    styles.messageButton,
                    isOpeningMessage && styles.buttonDisabled,
                    pressed && !isOpeningMessage && styles.pressed,
                  ]}
                >
                  {isOpeningMessage ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.white}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="chatbox"
                        size={18}
                        color={theme.colors.white}
                      />
                      <Text style={styles.messageButtonLabel}>Message</Text>
                    </>
                  )}
                </Pressable>
                <Pressable
                  onPress={handleToggleFollow}
                  disabled={isTogglingFollow}
                  style={({ pressed }) => [
                    isFollowing ? styles.secondaryButton : styles.followButton,
                    styles.messageButtonWidth,
                    isTogglingFollow && styles.buttonDisabled,
                    pressed && !isTogglingFollow && styles.pressed,
                  ]}
                >
                  {isTogglingFollow ? (
                    <ActivityIndicator
                      size="small"
                      color={
                        isFollowing ? theme.colors.text : theme.colors.white
                      }
                    />
                  ) : (
                    <Text
                      style={
                        isFollowing
                          ? styles.secondaryButtonLabel
                          : styles.followButtonLabel
                      }
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.loadingWrap}>
            <Text style={styles.loadingText}>
              {feedback ?? "This profile is unavailable."}
            </Text>
          </View>
        )}

        {feedback && profile ? (
          <Text style={styles.feedback}>{feedback}</Text>
        ) : null}

        {profile ? (
          <View style={styles.postsSection}>
            <Text style={styles.postsTitle}>Posts</Text>
            {isLoadingPosts ? (
              <View style={styles.postsLoadingWrap}>
                <ActivityIndicator size="small" color={theme.colors.accent} />
              </View>
            ) : posts.length ? (
              <View style={styles.postsList}>
                {posts.map((post, index) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    index={index}
                    onPress={() =>
                      router.push({
                        pathname: "/post/[id]",
                        params: { id: post.id },
                      })
                    }
                  />
                ))}
              </View>
            ) : (
              <View style={styles.postsEmptyCard}>
                <Text style={styles.postsEmptyTitle}>No posts yet</Text>
                <Text style={styles.postsEmptyBody}>
                  {profile.full_name} has not posted anything yet.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  headerSpacer: {
    width: 36,
  },
  loadingWrap: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.sm,
  },
  loadingText: {
    ...theme.typeScale.body,
    color: theme.colors.textMuted,
  },
  card: {
    backgroundColor: theme.colors.backgroundElevated,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  identityRow: {
    flexDirection: "row",
    gap: theme.spacing.md,
    alignItems: "center",
  },
  identityCopy: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  handle: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
  },
  joined: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  bio: {
    ...theme.typeScale.body,
    color: theme.colors.text,
  },
  statsRow: {
    flexDirection: "row",
    gap: theme.spacing.md,
  },
  statBlock: {
    flex: 1,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.sm,
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  statLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  buttonRow: {
    flexDirection: "row",
    gap: theme.spacing.sm,
  },
  messageButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: theme.spacing.xs,
  },
  messageButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  followButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  followButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  messageButtonWidth: {
    flex: 0.5,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  feedback: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  postsSection: {
    gap: theme.spacing.sm,
  },
  postsTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    paddingHorizontal: 2,
  },
  postsLoadingWrap: {
    minHeight: 76,
    alignItems: "center",
    justifyContent: "center",
  },
  postsList: {
    borderRadius: theme.radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  postsEmptyCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.md,
    gap: 4,
    alignItems: "center",
  },
  postsEmptyTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  postsEmptyBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  pressed: {
    opacity: 0.8,
  },
});
