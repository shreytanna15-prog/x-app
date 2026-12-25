import type { RealtimeChannel } from "@supabase/supabase-js";
import * as ImagePicker from "expo-image-picker";

import {
  getExtensionFromAsset,
  readAssetArrayBuffer,
} from "@/lib/media-upload";
import {
  getSupabaseSetupMessage,
  isSupabaseConfigured,
  supabase,
} from "@/lib/supabase";
import { getAuthUserId, requireUserId as requireAuthUserId } from "@/lib/auth-session";
import { isScreenshotMode } from "@/lib/auth-config";
import { feedPosts } from "@/mock/data";
import {
  getScreenshotComments,
  screenshotFollowingIds,
  screenshotPosts,
} from "@/mock/screenshot-data";
import type { Post, PostComment } from "@/types/posts";

const POST_MEDIA_BUCKET = "post-media";
const POST_SELECT = `
  id,
  user_id,
  content,
  image_path,
  image_bucket,
  image_mime_type,
  like_count,
  comment_count,
  share_count,
  repost_count,
  created_at,
  reply_to_post_id,
  author:profiles!posts_user_id_fkey (
    id,
    full_name,
    username,
    avatar_path
  )
`;

// Fallback in case posts.repost_count has not yet been migrated in Supabase
const POST_SELECT_FALLBACK = `
  id,
  user_id,
  content,
  image_path,
  image_bucket,
  image_mime_type,
  like_count,
  comment_count,
  share_count,
  created_at,
  reply_to_post_id,
  author:profiles!posts_user_id_fkey (
    id,
    full_name,
    username,
    avatar_path
  )
`;

const COMMENT_SELECT = `
  id,
  post_id,
  user_id,
  parent_comment_id,
  body,
  like_count,
  created_at,
  author:profiles!post_comments_user_id_fkey (
    id,
    full_name,
    username,
    avatar_path
  )
`;

type ProfileRelation =
  | {
      id: string;
      full_name: string;
      username: string;
      avatar_path: string | null;
    }
  | {
      id: string;
      full_name: string;
      username: string;
      avatar_path: string | null;
    }[]
  | null;

type PostRow = {
  id: string;
  user_id: string;
  content: string | null;
  image_path: string | null;
  image_bucket: string | null;
  image_mime_type: string | null;
  like_count: number | null;
  comment_count: number | null;
  share_count: number | null;
  repost_count: number | null;
  created_at: string;
  reply_to_post_id: string | null;
  author: ProfileRelation;
  image_url?: string | null;
};

type PostCommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id: string | null;
  body: string;
  like_count: number | null;
  created_at: string;
  author: ProfileRelation;
};

type CreatePostInput = {
  content: string;
  imageAsset?: ImagePicker.ImagePickerAsset | null;
};

type CreateMultiPostInput = {
  content: string;
  imageAssets: ImagePicker.ImagePickerAsset[];
};

function toAppError(error: unknown, fallbackMessage: string) {
  const setupMessage = getSupabaseSetupMessage(error);

  if (setupMessage) {
    return new Error(setupMessage);
  }

  if (error && typeof error === "object") {
    const errObj = error as { code?: string; message?: string };
    if (errObj.code === "42501") {
      return new Error(
        "Database permission denied (RLS policy). Please run supabase/sync-stale-migrations.sql in the Supabase SQL editor.",
      );
    }
    if (errObj.code === "PGRST205" || errObj.code === "42P01") {
      return new Error(
        "Database table not found. Please run supabase/post-hates-migration.sql in the Supabase SQL editor.",
      );
    }
    if (errObj.message) {
      return new Error(errObj.message);
    }
  }

  if (error instanceof Error) {
    return error;
  }

  return new Error(fallbackMessage);
}

function normalizeAuthor(author: ProfileRelation) {
  return Array.isArray(author) ? (author[0] ?? null) : author;
}

async function requireUserId() {
  if (!isSupabaseConfigured) {
    throw new Error(getSupabaseSetupMessage() ?? "Supabase is not configured.");
  }

  return requireAuthUserId();
}

async function getViewerId() {
  if (!isSupabaseConfigured) {
    return null;
  }

  return getAuthUserId();
}

function formatRelativeTimestamp(createdAt: string) {
  const diffMs = Date.now() - new Date(createdAt).getTime();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) {
    return "now";
  }

  if (diffMs < hour) {
    return `${Math.max(1, Math.floor(diffMs / minute))}m`;
  }

  if (diffMs < day) {
    return `${Math.max(1, Math.floor(diffMs / hour))}h`;
  }

  if (diffMs < 7 * day) {
    return `${Math.max(1, Math.floor(diffMs / day))}d`;
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(createdAt));
}

async function resolvePostImageUrls(rows: PostRow[]) {
  const resolved = await Promise.all(
    rows.map(async (row) => {
      if (!row.image_path) {
        return { ...row, image_url: null };
      }

      const bucket = row.image_bucket ?? POST_MEDIA_BUCKET;
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(row.image_path, 3600);

      if (error) {
        console.warn("Failed to resolve post image URL", error);
        return { ...row, image_url: null };
      }

      return { ...row, image_url: data.signedUrl };
    }),
  );

  return resolved;
}

async function getLikedPostIds(postIds: string[]) {
  const viewerId = await getViewerId();

  if (!viewerId || !postIds.length) {
    return new Set<string>();
  }

  const { data, error } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("user_id", viewerId)
    .in("post_id", postIds);

  if (error) {
    throw toAppError(error, "Unable to load your post likes right now.");
  }

  return new Set((data ?? []).map((item) => item.post_id as string));
}

function mapPost(
  row: PostRow,
  likedPostIds: Set<string>,
  repostedPostIds: Set<string>,
  hatedPostIds: Set<string> = new Set(),
): Post {
  const author = normalizeAuthor(row.author);

  return {
    id: row.id,
    userId: row.user_id,
    timestamp: formatRelativeTimestamp(row.created_at),
    content: row.content?.trim() ?? "",
    image: row.image_url ?? undefined,
    likes: row.like_count ?? 0,
    comments: row.comment_count ?? 0,
    shares: row.share_count ?? 0,
    liked: likedPostIds.has(row.id),
    reposted: repostedPostIds.has(row.id),
    repostCount: row.repost_count ?? 0,
    hated: hatedPostIds.has(row.id),
    replyTo: row.reply_to_post_id,
    createdAt: row.created_at,
    author: author
      ? {
          id: author.id,
          name: author.full_name,
          handle: `@${author.username}`,
          avatar: author.avatar_path,
        }
      : undefined,
  };
}

function mapComment(row: PostCommentRow): PostComment {
  const author = normalizeAuthor(row.author);

  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    parentCommentId: row.parent_comment_id,
    timestamp: formatRelativeTimestamp(row.created_at),
    content: row.body,
    likes: row.like_count ?? 0,
    createdAt: row.created_at,
    author: author
      ? {
          id: author.id,
          name: author.full_name,
          handle: `@${author.username}`,
          avatar: author.avatar_path,
        }
      : undefined,
  };
}

function buildCommentTree(comments: PostComment[]) {
  const commentMap = new Map<string, PostComment>();
  const roots: PostComment[] = [];

  for (const comment of comments) {
    commentMap.set(comment.id, { ...comment, children: [] });
  }

  for (const comment of commentMap.values()) {
    if (comment.parentCommentId) {
      const parent = commentMap.get(comment.parentCommentId);

      if (parent) {
        parent.children = [...(parent.children ?? []), comment];
        continue;
      }
    }

    roots.push(comment);
  }

  return roots;
}

async function uploadPostImage(
  userId: string,
  asset: ImagePicker.ImagePickerAsset,
) {
  const extension = getExtensionFromAsset(asset);
  const objectPath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const file = await readAssetArrayBuffer(asset);

  const { error } = await supabase.storage
    .from(POST_MEDIA_BUCKET)
    .upload(objectPath, file, {
      contentType: asset.mimeType ?? "image/jpeg",
      upsert: false,
    });

  if (error) {
    throw toAppError(error, "Unable to upload your photo.");
  }

  return {
    image_bucket: POST_MEDIA_BUCKET,
    image_path: objectPath,
    image_mime_type: asset.mimeType ?? "image/jpeg",
  };
}

export async function pickPostImage() {
  const assets = await pickPostImages(1);
  return assets[0] ?? null;
}

export async function pickPostImages(maxSelection = 6) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error("Photo access is required to attach an image.");
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: maxSelection === 1,
    allowsMultipleSelection: maxSelection > 1,
    selectionLimit: maxSelection,
    orderedSelection: true,
    quality: 0.86,
  });

  if (result.canceled || !result.assets.length) {
    return [];
  }

  return result.assets.slice(0, Math.max(1, maxSelection));
}

export async function fetchFeedPosts() {
  if (isScreenshotMode) {
    return screenshotPosts;
  }

  if (!isSupabaseConfigured) {
    return feedPosts;
  }

  try {
    let rows: PostRow[] = [];
    const { data, error } = await supabase
      .from("posts")
      .select(POST_SELECT)
      .order("created_at", {
        ascending: false,
      });

    if (error) {
      if (error.code === "42703") {
        const fallback = await supabase
          .from("posts")
          .select(POST_SELECT_FALLBACK)
          .order("created_at", {
            ascending: false,
          });

        if (!fallback.error && fallback.data) {
          rows = fallback.data as PostRow[];
        } else {
          console.warn("Unable to load posts from Supabase fallback:", fallback.error);
          return feedPosts;
        }
      } else {
        console.warn("Unable to load posts from Supabase, falling back to mock posts:", error);
        return feedPosts;
      }
    } else {
      rows = (data ?? []) as PostRow[];
    }

    if (!rows.length) {
      return feedPosts;
    }

    const postIds = rows.map((row) => row.id);
    const [resolvedRows, likedPostIds, repostedPostIds, hatedPostIds] = await Promise.all([
      resolvePostImageUrls(rows),
      getLikedPostIds(postIds),
      getRepostedPostIds(postIds),
      getHatedPostIds(postIds),
    ]);

    return resolvedRows.map((row) => mapPost(row, likedPostIds, repostedPostIds, hatedPostIds));
  } catch (error) {
    console.warn("Error fetching feed posts, falling back to mock posts:", error);
    return feedPosts;
  }
}

export async function fetchPostsByUserId(userId: string) {
  if (isScreenshotMode) {
    return screenshotPosts.filter((post) => post.userId === userId);
  }

  if (!isSupabaseConfigured) {
    throw new Error(getSupabaseSetupMessage() ?? "Supabase is not configured.");
  }

  if (!userId) {
    return [];
  }

  let rows: PostRow[] = [];
  const { data, error } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("user_id", userId)
    .order("created_at", {
      ascending: false,
    });

  if (error) {
    if (error.code === "42703") {
      const fallback = await supabase
        .from("posts")
        .select(POST_SELECT_FALLBACK)
        .eq("user_id", userId)
        .order("created_at", {
          ascending: false,
        });

      if (!fallback.error && fallback.data) {
        rows = fallback.data as PostRow[];
      } else {
        throw toAppError(fallback.error, "Unable to load this user's posts right now.");
      }
    } else {
      throw toAppError(error, "Unable to load this user's posts right now.");
    }
  } else {
    rows = (data ?? []) as PostRow[];
  }

  const postIds = rows.map((row) => row.id);
  const [resolvedRows, likedPostIds, repostedPostIds, hatedPostIds] = await Promise.all([
    resolvePostImageUrls(rows),
    getLikedPostIds(postIds),
    getRepostedPostIds(postIds),
    getHatedPostIds(postIds),
  ]);

  return resolvedRows.map((row) => mapPost(row, likedPostIds, repostedPostIds, hatedPostIds));
}

export async function fetchFollowingUserIds() {
  if (isScreenshotMode) {
    return screenshotFollowingIds;
  }

  const viewerId = await getViewerId();

  if (!viewerId) {
    return [];
  }

  const { data, error } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", viewerId);

  if (error) {
    throw toAppError(error, "Unable to load who you follow right now.");
  }

  return (data ?? []).map((row) => row.following_id as string);
}

export async function fetchPostById(postId: string) {
  if (!postId) {
    return null;
  }

  if (isScreenshotMode) {
    return screenshotPosts.find((p) => p.id === postId) ?? null;
  }

  const mockPost = feedPosts.find((p) => p.id === postId);

  if (!isSupabaseConfigured) {
    return mockPost ?? null;
  }

  try {
    let rowData: PostRow | null = null;
    const { data, error } = await supabase
      .from("posts")
      .select(POST_SELECT)
      .eq("id", postId)
      .maybeSingle();

    if (error) {
      if (error.code === "42703") {
        const fallback = await supabase
          .from("posts")
          .select(POST_SELECT_FALLBACK)
          .eq("id", postId)
          .maybeSingle();

        if (!fallback.error && fallback.data) {
          rowData = fallback.data as PostRow;
        }
      }
    } else if (data) {
      rowData = data as PostRow;
    }

    if (!rowData) {
      return mockPost ?? null;
    }

    const [resolved] = await resolvePostImageUrls([rowData]);
    const [likedPostIds, repostedPostIds, hatedPostIds] = await Promise.all([
      getLikedPostIds([postId]),
      getRepostedPostIds([postId]),
      getHatedPostIds([postId]),
    ]);
    return mapPost(resolved, likedPostIds, repostedPostIds, hatedPostIds);
  } catch {
    return mockPost ?? null;
  }
}

export async function fetchPostComments(postId: string) {
  if (isScreenshotMode) {
    return getScreenshotComments(postId);
  }

  if (!isSupabaseConfigured || !postId) {
    return [];
  }

  const { data, error } = await supabase
    .from("post_comments")
    .select(COMMENT_SELECT)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) {
    throw toAppError(error, "Unable to load comments right now.");
  }

  return buildCommentTree(((data ?? []) as PostCommentRow[]).map(mapComment));
}

export async function togglePostLike(postId: string, shouldLike: boolean) {
  const userId = await requireUserId();

  if (shouldLike) {
    const { error } = await supabase.from("post_likes").upsert(
      {
        post_id: postId,
        user_id: userId,
      },
      {
        onConflict: "post_id,user_id",
        ignoreDuplicates: true,
      },
    );

    if (error) {
      throw toAppError(error, "Unable to like this post right now.");
    }
  } else {
    const { error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);

    if (error) {
      throw toAppError(error, "Unable to unlike this post right now.");
    }
  }

  const { data, error } = await supabase
    .from("posts")
    .select("like_count")
    .eq("id", postId)
    .single();

  if (error) {
    throw toAppError(error, "Unable to refresh the like count right now.");
  }

  return (data.like_count as number | null) ?? 0;
}

export async function togglePostRepost(postId: string) {
  const { data, error } = await supabase.rpc("toggle_post_repost", {
    p_post_id: postId,
  });

  if (error) {
    throw toAppError(error, "Unable to repost right now.");
  }

  const result = data as { reposted: boolean; repost_count: number };
  return result;
}

export async function repostWithComment(postId: string, comment: string) {
  const { data, error } = await supabase.rpc("repost_with_comment", {
    p_post_id: postId,
    p_comment: comment || null,
  });

  if (error) {
    throw toAppError(error, "Unable to repost right now.");
  }

  const result = data as { repost_id: string; reposted: boolean; repost_count: number };
  return result;
}

export async function getRepostedPostIds(postIds: string[]) {
  const viewerId = await getViewerId();

  if (!viewerId || !postIds.length) {
    return new Set<string>();
  }

  const { data, error } = await supabase
    .from("post_reposts")
    .select("post_id")
    .eq("user_id", viewerId)
    .in("post_id", postIds);

  if (error) {
    return new Set<string>();
  }

  return new Set((data ?? []).map((item) => item.post_id as string));
}

export async function getHatedPostIds(postIds: string[]) {
  const viewerId = await getViewerId();

  if (!viewerId || !postIds.length) {
    return new Set<string>();
  }

  const { data, error } = await supabase
    .from("post_hates")
    .select("post_id")
    .eq("user_id", viewerId)
    .in("post_id", postIds);

  if (error) {
    return new Set<string>();
  }

  return new Set((data ?? []).map((item) => item.post_id as string));
}

export async function togglePostHate(postId: string) {
  const userId = await requireUserId();

  // Try RPC first
  try {
    const { data, error } = await supabase.rpc("toggle_post_hate", {
      p_post_id: postId,
    });
    if (!error && data) {
      return data as { hated: boolean; hate_count: number };
    }
  } catch (_) {}

  // Fallback to direct table operations on post_hates
  const { data: existing } = await supabase
    .from("post_hates")
    .select("id")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    const { error: delErr } = await supabase
      .from("post_hates")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);

    if (delErr) {
      throw toAppError(delErr, "Unable to remove hate reaction.");
    }
    return { hated: false, hate_count: 0 };
  } else {
    const { error: insErr } = await supabase.from("post_hates").insert({
      post_id: postId,
      user_id: userId,
    });

    if (insErr) {
      throw toAppError(insErr, "Unable to record hate post in database.");
    }
    return { hated: true, hate_count: 1 };
  }
}

export async function createPostComment(
  postId: string,
  body: string,
  parentCommentId: string | null = null,
) {
  const userId = await requireUserId();
  const trimmedBody = body.trim();

  if (!trimmedBody) {
    throw new Error("Reply cannot be empty.");
  }

  const { data, error } = await supabase
    .from("post_comments")
    .insert({
      post_id: postId,
      user_id: userId,
      parent_comment_id: parentCommentId,
      body: trimmedBody,
    })
    .select(COMMENT_SELECT)
    .single();

  if (error) {
    throw toAppError(error, "Unable to post your reply right now.");
  }

  return mapComment(data as PostCommentRow);
}

export async function createPost({ content, imageAsset }: CreatePostInput) {
  const userId = await requireUserId();
  const trimmedContent = content.trim();

  if (!trimmedContent && !imageAsset) {
    throw new Error("Add text or attach an image before posting.");
  }

  let upload: {
    image_bucket: string;
    image_path: string;
    image_mime_type: string;
  } | null = null;

  try {
    if (imageAsset) {
      upload = await uploadPostImage(userId, imageAsset);
    }

    const { data, error } = await supabase
      .from("posts")
      .insert({
        user_id: userId,
        content: trimmedContent || null,
        ...upload,
      })
      .select("id")
      .single();

    if (error) {
      console.error("[createPost] insert error:", error);
      throw error;
    }

    return data.id as string;
  } catch (error) {
    console.error("[createPost] catch block error:", error);
    if (upload?.image_path) {
      const { error: removeError } = await supabase.storage
        .from(upload.image_bucket)
        .remove([upload.image_path]);

      if (removeError) {
        console.warn(
          "Failed to clean up post image after insert failure",
          removeError,
        );
      }
    }

    throw toAppError(error, "Unable to publish your post right now.");
  }
}

export async function createPostsWithImages({
  content,
  imageAssets,
}: CreateMultiPostInput) {
  const trimmedContent = content.trim();

  if (!trimmedContent && !imageAssets.length) {
    throw new Error("Add text or attach an image before posting.");
  }

  if (imageAssets.length <= 1) {
    const postId = await createPost({
      content: trimmedContent,
      imageAsset: imageAssets[0] ?? null,
    });
    return [postId];
  }

  const userId = await requireUserId();
  const uploads: {
    image_bucket: string;
    image_path: string;
    image_mime_type: string;
  }[] = [];

  try {
    for (const asset of imageAssets) {
      const upload = await uploadPostImage(userId, asset);
      uploads.push(upload);
    }

    const rows = uploads.map((upload) => ({
      user_id: userId,
      content: trimmedContent || null,
      ...upload,
    }));

    const { data, error } = await supabase
      .from("posts")
      .insert(rows)
      .select("id");

    if (error) {
      throw error;
    }

    return (data ?? []).map((row) => row.id as string);
  } catch (error) {
    const uploadedPaths = uploads.map((upload) => upload.image_path);

    if (uploadedPaths.length) {
      const { error: removeError } = await supabase.storage
        .from(POST_MEDIA_BUCKET)
        .remove(uploadedPaths);

      if (removeError) {
        console.warn(
          "Failed to clean up uploaded images after multi-post failure",
          removeError,
        );
      }
    }

    throw toAppError(error, "Unable to publish your post right now.");
  }
}

export function subscribeToPosts(onChange: () => void) {
  if (!isSupabaseConfigured || isScreenshotMode) {
    return null;
  }

  const channel = supabase
    .channel(`posts-${Date.now()}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "posts" },
      onChange,
    )
    .subscribe();

  return channel;
}

export function unsubscribePostChannel(channel: RealtimeChannel | null) {
  if (!channel) {
    return;
  }

  void supabase.removeChannel(channel);
}
