import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Avatar } from '@/components/avatar';
import { PostCard } from '@/components/post-card';
import { ScreenShell } from '@/components/screen-shell';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { createPostComment, fetchPostById, fetchPostComments } from '@/lib/posts';
import { commentsByPostId, currentUserId, getPostById, type Comment as MockComment, usersById } from '@/mock/data';
import type { Post, PostComment } from '@/types/posts';

function mapMockComments(postId: string, comments: MockComment[]): PostComment[] {
  return comments.map((comment) => ({
    id: comment.id,
    postId,
    userId: comment.userId,
    timestamp: comment.timestamp,
    content: comment.content,
    likes: comment.likes,
    children: mapMockComments(postId, comment.children ?? []),
  }));
}

function countComments(comments: PostComment[]): number {
  return comments.reduce((total, comment) => total + 1 + countComments(comment.children ?? []), 0);
}

export default function PostDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const currentUser = usersById[currentUserId];
  const viewer = {
    avatar: profile?.avatar_path ?? currentUser.avatar,
    name: profile?.full_name ?? currentUser.name,
  };
  const replyInputRef = useRef<TextInput>(null);
  const [reply, setReply] = useState('');
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [submittingReply, setSubmittingReply] = useState(false);

  const loadThread = useCallback(async () => {
    if (!id) {
      setPost(null);
      setComments([]);
      return;
    }

    try {
      const [nextPost, nextComments] = await Promise.all([fetchPostById(id), fetchPostComments(id)]);
      setPost(nextPost ?? getPostById(id) ?? null);
      setComments(nextComments);
    } catch (error) {
      console.warn('Failed to load post detail', error);
      setPost(getPostById(id) ?? null);
      setComments(mapMockComments(id, commentsByPostId[id] ?? []));
    }
  }, [id]);

  useEffect(() => {
    let isMounted = true;

    const run = async () => {
      if (!isMounted) {
        return;
      }

      await loadThread();
    };

    void run();

    return () => {
      isMounted = false;
    };
  }, [loadThread]);

  const handleSubmitReply = async () => {
    if (!id || !reply.trim() || submittingReply) {
      return;
    }

    setSubmittingReply(true);

    try {
      const nextComment = await createPostComment(id, reply);
      setComments((current) => [...current, { ...nextComment, children: [] }]);
      setPost((current) => (current ? { ...current, comments: current.comments + 1 } : current));
      setReply('');
      replyInputRef.current?.focus();
    } catch (error) {
      Alert.alert(
        'Reply unavailable',
        error instanceof Error ? error.message : 'Unable to post your reply right now.'
      );
    } finally {
      setSubmittingReply(false);
    }
  };

  if (post === undefined) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.loadingState}>
          <ActivityIndicator size="small" color={theme.colors.accent} />
          <Text style={styles.loadingLabel}>Loading post</Text>
        </View>
      </ScreenShell>
    );
  }

  if (!post) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>Post unavailable</Text>
          <Pressable onPress={() => router.back()} style={styles.primaryButton}>
            <Text style={styles.primaryLabel}>Go back</Text>
          </Pressable>
        </View>
      </ScreenShell>
    );
  }

  const replyCount = Math.max(post.comments, countComments(comments));

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.select({ ios: 'padding', default: undefined })}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Post</Text>
          <View style={styles.headerPlaceholder} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.contentContainer}>
          <PostCard post={post} onCommentPress={() => replyInputRef.current?.focus()} />

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Replies</Text>
            <Text style={styles.sectionMeta}>{replyCount} replies</Text>
          </View>

          {comments.length ? (
            comments.map((comment) => renderComment(comment))
          ) : (
            <View style={styles.emptyReplies}>
              <Text style={styles.emptyRepliesText}>No replies yet. Start the conversation.</Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.replyBar}>
          <Avatar uri={viewer.avatar} size={38} label={viewer.name} />
          <View style={styles.replyInputWrap}>
            <TextInput
              ref={replyInputRef}
              value={reply}
              onChangeText={setReply}
              placeholder="Post your reply"
              placeholderTextColor={theme.colors.textMuted}
              style={styles.replyInput}
            />
            <Pressable
              disabled={!reply.trim() || submittingReply}
              onPress={handleSubmitReply}
              style={({ pressed }) => [
                styles.replySend,
                (!reply.trim() || submittingReply) && styles.replySendDisabled,
                pressed && reply.trim() && !submittingReply && styles.pressed,
              ]}>
              {submittingReply ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Text style={styles.replySendLabel}>Reply</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </ScreenShell>
  );
}

function renderComment(comment: PostComment, depth = 0): React.JSX.Element {
  const fallbackUser = usersById[comment.userId];
  const user = {
    name: comment.author?.name ?? fallbackUser?.name ?? 'Unknown user',
    handle: comment.author?.handle ?? fallbackUser?.handle ?? '@unknown',
    avatar: comment.author?.avatar ?? fallbackUser?.avatar ?? '',
  };

  return (
    <View
      key={comment.id}
      style={[styles.commentCard, depth > 0 && styles.commentChild, depth > 0 && { marginLeft: 24 }]}>
      <View style={styles.commentHeader}>
        <Avatar uri={user.avatar} size={36} label={user.name} />
        <View style={styles.commentContent}>
          <View style={styles.commentMeta}>
            <Text style={styles.commentName}>{user.name}</Text>
            <Text style={styles.commentTimestamp}>{`${user.handle} . ${comment.timestamp}`}</Text>
          </View>
          <Text style={styles.commentText}>{comment.content}</Text>
          <View style={styles.commentFooter}>
            <Ionicons name="heart-outline" size={15} color={theme.colors.textMuted} />
            <Text style={styles.commentLikes}>{comment.likes}</Text>
          </View>
        </View>
      </View>
      {comment.children?.map((child) => renderComment(child, depth + 1))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  headerButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  headerPlaceholder: {
    width: 34,
  },
  contentContainer: {
    paddingBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  sectionTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  sectionMeta: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  emptyReplies: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
  },
  emptyRepliesText: {
    ...theme.typeScale.body,
    color: theme.colors.textMuted,
  },
  commentCard: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  commentChild: {
    paddingLeft: theme.spacing.sm,
    borderLeftWidth: 1,
    borderLeftColor: theme.colors.border,
    marginTop: theme.spacing.sm,
  },
  commentHeader: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  commentContent: {
    flex: 1,
    gap: 6,
  },
  commentMeta: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  commentName: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  commentTimestamp: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  commentText: {
    ...theme.typeScale.body,
    color: theme.colors.text,
  },
  commentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  commentLikes: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  replyInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius.pill,
    paddingLeft: theme.spacing.md,
    paddingRight: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  replyInput: {
    flex: 1,
    ...theme.typeScale.body,
    color: theme.colors.text,
    paddingVertical: 14,
  },
  replySend: {
    minWidth: 72,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
  },
  replySendDisabled: {
    backgroundColor: theme.colors.surfaceAlt,
  },
  replySendLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.background,
  },
  loadingLabel: {
    ...theme.typeScale.body,
    color: theme.colors.textMuted,
  },
  emptyTitle: {
    ...theme.typeScale.title,
    color: theme.colors.text,
  },
  primaryButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
  },
  primaryLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  pressed: {
    opacity: 0.72,
  },
});
