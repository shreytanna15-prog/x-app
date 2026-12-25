import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  Contact,
  ContactField,
  requestPermissionsAsync as requestContactsPermissionsAsync,
} from "expo-contacts";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";

import {
  encodeLocationMessage,
  parseLocationMessage,
  type ChatLocationPayload,
} from "@/lib/chat-location";
import { saveVideoToCache } from "@/lib/chat-media";
import {
  getCachedSignedUrl,
  rememberSignedUrl,
} from "@/lib/message-media";
import { getExtensionFromAsset } from "@/lib/media-upload";
import {
    getPhoneLast4,
    hashPhoneNumber,
    normalizePhoneNumber,
} from "@/lib/phone";
import { isAuthSkipped, isScreenshotMode } from "@/lib/auth-config";
import {
  getScreenshotMessages,
  getScreenshotThreadDetail,
  screenshotContactMatches,
  screenshotDirectory,
  screenshotThreads,
} from "@/mock/screenshot-data";
import { requireUserId } from "@/lib/auth-session";
import { supabase } from "@/lib/supabase";
import type {
    ChatMessageRecord,
    ContactMatch,
    DirectoryPerson,
    InboxThread,
    SyncedContactPayload,
    ThreadDetail,
} from "@/types/messaging";
import {
  fetchMockContactMatches,
  fetchMockInboxThreads,
  fetchMockPeopleDirectory,
  isMockMessagingBranchEnabled,
  mockFetchThreadDetail,
} from "@/lib/messaging-mock";

const CHAT_MEDIA_BUCKET = "chat-media";

async function withSignedMediaUrls(messages: ChatMessageRecord[]) {
  const resolved = await Promise.all(
    messages.map(async (message) => {
      if (!message.media_path) {
        return { ...message, media_url: null };
      }

      const cachedUrl = getCachedSignedUrl(message.media_path);

      if (cachedUrl) {
        return { ...message, media_url: cachedUrl };
      }

      const bucket = message.media_bucket ?? CHAT_MEDIA_BUCKET;
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(message.media_path, 60 * 60);

      if (error) {
        console.warn("Failed to resolve media URL", error);
        return { ...message, media_url: null };
      }

      rememberSignedUrl(message.media_path, data.signedUrl);

      return { ...message, media_url: data.signedUrl };
    }),
  );

  return resolved;
}

function withCachedMediaUrls(messages: ChatMessageRecord[]) {
  return messages.map((message) => ({
    ...message,
    media_url: message.media_path
      ? getCachedSignedUrl(message.media_path) ?? null
      : null,
  }));
}

export async function resolveThreadMessageMediaUrls(messages: ChatMessageRecord[]) {
  return withSignedMediaUrls(messages);
}

export async function fetchInboxThreads() {
  if (isScreenshotMode) {
    return screenshotThreads;
  }

  if (await isMockMessagingBranchEnabled()) {
    return fetchMockInboxThreads();
  }

  const { data, error } = await supabase.rpc("get_inbox_threads");

  if (error) {
    throw error;
  }

  const rawThreads = (data ?? []) as InboxThread[];

  let threads = rawThreads.map((thread) => ({
    ...thread,
    followed_by: thread.followed_by ?? false,
    is_favourite: thread.is_favourite ?? false,
  }));

  // If DB function does not return peer_last_read_at yet, enrich from chat_thread_members & chat_messages
  const needsEnrichment = threads.some(
    (t) =>
      !!t.last_message_preview &&
      !!t.last_message_sender_id &&
      t.peer_last_read_at === undefined,
  );

  if (needsEnrichment && threads.length > 0) {
    try {
      const activeThreadIds = threads
        .filter((t) => !!t.last_message_preview && !!t.last_message_sender_id)
        .map((t) => t.thread_id);

      if (activeThreadIds.length > 0) {
        const [{ data: memberRows }, { data: messageRows }] = await Promise.all([
          supabase
            .from("chat_thread_members")
            .select("thread_id, user_id, last_read_at")
            .in("thread_id", activeThreadIds),
          supabase
            .from("chat_messages")
            .select("thread_id, delivered_at, created_at")
            .in("thread_id", activeThreadIds)
            .order("created_at", { ascending: false }),
        ]);

        const memberMap = new Map<string, string | null>();
        (memberRows ?? []).forEach((row: { thread_id: string; user_id: string; last_read_at: string | null }) => {
          memberMap.set(`${row.thread_id}:${row.user_id}`, row.last_read_at);
        });

        const deliveredMap = new Map<string, string | null>();
        (messageRows ?? []).forEach((row: { thread_id: string; delivered_at: string | null }) => {
          if (!deliveredMap.has(row.thread_id)) {
            deliveredMap.set(row.thread_id, row.delivered_at);
          }
        });

        threads = threads.map((thread) => ({
          ...thread,
          peer_last_read_at:
            thread.peer_last_read_at !== undefined
              ? thread.peer_last_read_at
              : memberMap.get(`${thread.thread_id}:${thread.peer_id}`) ?? null,
          last_message_delivered_at:
            thread.last_message_delivered_at !== undefined
              ? thread.last_message_delivered_at
              : deliveredMap.get(thread.thread_id) ?? null,
        }));
      }
    } catch {
      // Enrichment fallback shouldn't block inbox display
    }
  }

  return threads;
}

export function isPendingInboxThread(threadId: string) {
  return threadId.startsWith("pending:");
}

export function mergeFollowerDirectoryIntoThreads(
  threads: InboxThread[],
  people: DirectoryPerson[],
) {
  const directoryById = new Map(
    people.map((person) => [person.profile_id, person]),
  );

  const enrichedThreads = threads.map((thread) => {
    const person = directoryById.get(thread.peer_id);
    if (!person) {
      return thread;
    }

    return {
      ...thread,
      followed_by: thread.followed_by || person.followed_by,
      is_mutual_follow: thread.is_mutual_follow || person.is_mutual_follow,
      is_contact: thread.is_contact || person.is_contact,
    };
  });

  const threadByPeer = new Map(
    enrichedThreads.map((thread) => [thread.peer_id, thread]),
  );
  const knownThreadIds = new Set(
    enrichedThreads.map((thread) => thread.thread_id),
  );
  const extras: InboxThread[] = [];

  for (const person of people) {
    if (!person.followed_by || threadByPeer.has(person.profile_id)) {
      continue;
    }

    // Never reuse another peer's thread_id in the inbox list — duplicate keys
    // make React bind the wrong row to onPress (tap A, open B).
    const existingId = person.existing_thread_id;
    const threadId =
      existingId && !knownThreadIds.has(existingId)
        ? existingId
        : `pending:${person.profile_id}`;

    extras.push({
      thread_id: threadId,
      thread_kind: person.is_mutual_follow ? "mutual_follow" : "contact",
      last_message_preview: null,
      last_message_at: null,
      last_message_sender_id: null,
      unread_count: 0,
      peer_id: person.profile_id,
      peer_name: person.full_name,
      peer_username: person.username,
      peer_avatar_path: person.avatar_path,
      is_contact: person.is_contact,
      is_mutual_follow: person.is_mutual_follow,
      followed_by: true,
      is_favourite: false,
    });
    knownThreadIds.add(threadId);
    threadByPeer.set(person.profile_id, extras[extras.length - 1]);
  }

  return [...enrichedThreads, ...extras].sort((left, right) => {
    const leftTime = left.last_message_at
      ? new Date(left.last_message_at).getTime()
      : 0;
    const rightTime = right.last_message_at
      ? new Date(right.last_message_at).getTime()
      : 0;

    if (rightTime !== leftTime) {
      return rightTime - leftTime;
    }

    return left.peer_name.localeCompare(right.peer_name);
  });
}

export function mergeContactMatchesIntoThreads(
  threads: InboxThread[],
  contacts: ContactMatch[],
) {
  const contactById = new Map(
    contacts.map((contact) => [contact.profile_id, contact]),
  );

  const enrichedThreads = threads.map((thread) => {
    const contact = contactById.get(thread.peer_id);
    if (!contact) {
      return thread;
    }

    // Keep profile identity as peer_name. Overwriting with the phonebook label
    // made rows like "Shrey Tanna" open Anwb's thread (@abc) and confused navigation.
    return {
      ...thread,
      is_contact: true,
      contact_label: contact.contact_name?.trim() || null,
    };
  });

  const threadByPeer = new Map(
    enrichedThreads.map((thread) => [thread.peer_id, thread]),
  );
  const knownThreadIds = new Set(
    enrichedThreads.map((thread) => thread.thread_id),
  );
  const extras: InboxThread[] = [];

  for (const contact of contacts) {
    if (threadByPeer.has(contact.profile_id)) {
      continue;
    }

    // Same guard as follower merge: one inbox row per thread_id.
    const existingId = contact.existing_thread_id;
    const threadId =
      existingId && !knownThreadIds.has(existingId)
        ? existingId
        : `pending:${contact.profile_id}`;

    extras.push({
      thread_id: threadId,
      thread_kind: "contact",
      last_message_preview: contact.phone_last4
        ? `In phonebook · ••••${contact.phone_last4}`
        : "In your phonebook",
      last_message_at: null,
      last_message_sender_id: null,
      unread_count: 0,
      peer_id: contact.profile_id,
      peer_name: contact.full_name,
      peer_username: contact.username,
      peer_avatar_path: contact.avatar_path,
      contact_label: contact.contact_name?.trim() || null,
      is_contact: true,
      is_mutual_follow: contact.is_mutual_follow,
      followed_by: false,
      is_favourite: false,
    });
    knownThreadIds.add(threadId);
    threadByPeer.set(contact.profile_id, extras[extras.length - 1]);
  }

  return [...enrichedThreads, ...extras].sort((left, right) => {
    const leftTime = left.last_message_at
      ? new Date(left.last_message_at).getTime()
      : 0;
    const rightTime = right.last_message_at
      ? new Date(right.last_message_at).getTime()
      : 0;

    if (rightTime !== leftTime) {
      return rightTime - leftTime;
    }

    return left.peer_name.localeCompare(right.peer_name);
  });
}

export function isOptimisticChatMessageId(messageId: string) {
  return messageId.startsWith("local-");
}

export async function setChatFavourite(peerId: string, favourite: boolean) {
  const userId = await requireUserId();

  if (favourite) {
    const { error } = await supabase.from("chat_favourites").upsert(
      {
        user_id: userId,
        peer_id: peerId,
      },
      { onConflict: "user_id,peer_id" },
    );

    if (error) {
      throw error;
    }

    return;
  }

  const { error } = await supabase
    .from("chat_favourites")
    .delete()
    .eq("user_id", userId)
    .eq("peer_id", peerId);

  if (error) {
    throw error;
  }
}

export async function toggleChatFavourite(peerId: string, isFavourite: boolean) {
  await setChatFavourite(peerId, !isFavourite);
}

export async function fetchContactMatches() {
  if (isScreenshotMode) {
    return screenshotContactMatches;
  }

  if (await isMockMessagingBranchEnabled()) {
    return fetchMockContactMatches();
  }

  const { data, error } = await supabase.rpc("get_contact_matches");

  if (error) {
    throw error;
  }

  return (data ?? []) as ContactMatch[];
}

export async function fetchPeopleDirectory() {
  if (isScreenshotMode) {
    return screenshotDirectory;
  }

  if (await isMockMessagingBranchEnabled()) {
    return fetchMockPeopleDirectory();
  }

  const { data, error } = await supabase.rpc("get_people_directory");

  if (error) {
    throw error;
  }

  return (data ?? []) as DirectoryPerson[];
}

export async function fetchThreadDetail(threadId: string) {
  if (isScreenshotMode) {
    return getScreenshotThreadDetail(threadId);
  }

  if (await isMockMessagingBranchEnabled()) {
    return mockFetchThreadDetail(threadId);
  }

  const { data, error } = await supabase.rpc("get_thread_detail", {
    selected_thread_id: threadId,
  });

  if (error) {
    throw error;
  }

  return ((data ?? [])[0] ?? null) as ThreadDetail | null;
}

export const THREAD_MESSAGES_PAGE_SIZE = 30;

export type ThreadMessagesPage = {
  messages: ChatMessageRecord[];
  hasMoreOlder: boolean;
};

export type FetchThreadMessagesPageOptions = {
  limit?: number;
  beforeCreatedAt?: string | null;
};

const THREAD_MESSAGE_SELECT_FULL =
  "id, thread_id, sender_id, body, media_path, media_bucket, media_mime_type, created_at, delivered_at, reply_to_message_id, deleted_at, deleted_by";

const THREAD_MESSAGE_SELECT_BASE =
  "id, thread_id, sender_id, body, media_path, media_bucket, media_mime_type, created_at, delivered_at";

function normalizeThreadMessageRows(
  rows: Array<Record<string, unknown>>,
  includeExtendedFields: boolean,
): ChatMessageRecord[] {
  return rows.map((message) => ({
    id: message.id as string,
    thread_id: message.thread_id as string,
    sender_id: message.sender_id as string,
    body: (message.body as string | null) ?? null,
    media_path: (message.media_path as string | null) ?? null,
    media_bucket: (message.media_bucket as string | null) ?? null,
    media_mime_type: (message.media_mime_type as string | null) ?? null,
    created_at: message.created_at as string,
    delivered_at: (message.delivered_at as string | null) ?? null,
    reply_to_message_id: includeExtendedFields
      ? ((message.reply_to_message_id as string | null) ?? null)
      : null,
    deleted_at: includeExtendedFields
      ? ((message.deleted_at as string | null) ?? null)
      : null,
    deleted_by: includeExtendedFields
      ? ((message.deleted_by as string | null) ?? null)
      : null,
    media_url: undefined,
  }));
}

function sliceThreadMessagesPage(
  rows: ChatMessageRecord[],
  limit: number,
): ThreadMessagesPage {
  const hasMoreOlder = rows.length > limit;
  const messages = hasMoreOlder ? rows.slice(1) : rows;

  return {
    messages: withCachedMediaUrls(messages),
    hasMoreOlder,
  };
}

async function filterHiddenMessages(messages: ChatMessageRecord[]) {
  const senderId = await requireUserId();

  try {
    const ids = messages.map((message) => message.id);

    if (!ids.length) {
      return messages;
    }

    const { data: hides } = await supabase
      .from("chat_message_hides")
      .select("message_id")
      .eq("user_id", senderId)
      .in("message_id", ids);

    const hiddenIds = new Set((hides ?? []).map((hide) => hide.message_id));
    return messages.filter((message) => !hiddenIds.has(message.id));
  } catch {
    return messages;
  }
}

async function fetchThreadMessagesPageFallback(
  threadId: string,
  limit: number,
  beforeCreatedAt: string | null,
): Promise<ThreadMessagesPage> {
  const fetchLimit = Math.max(limit, 1) + 1;

  async function runQuery(columns: string, includeExtendedFields: boolean) {
    let query = supabase
      .from("chat_messages")
      .select(columns)
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(fetchLimit);

    if (beforeCreatedAt) {
      query = query.lt("created_at", beforeCreatedAt);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return normalizeThreadMessageRows(
      (data ?? []) as unknown as Array<Record<string, unknown>>,
      includeExtendedFields,
    );
  }

  let rows: ChatMessageRecord[] = [];

  try {
    rows = await runQuery(THREAD_MESSAGE_SELECT_FULL, true);
  } catch {
    rows = await runQuery(THREAD_MESSAGE_SELECT_BASE, false);
  }

  rows = await filterHiddenMessages(rows);
  rows = [...rows].reverse();

  return sliceThreadMessagesPage(rows, limit);
}

function parseThreadMessagesPage(
  rows: ChatMessageRecord[],
  limit: number,
): ThreadMessagesPage {
  return sliceThreadMessagesPage(rows, limit);
}

export async function fetchThreadMessagesPage(
  threadId: string,
  options: FetchThreadMessagesPageOptions = {},
): Promise<ThreadMessagesPage> {
  const limit = options.limit ?? THREAD_MESSAGES_PAGE_SIZE;
  const beforeCreatedAt = options.beforeCreatedAt ?? null;

  if (isScreenshotMode) {
    return {
      messages: beforeCreatedAt ? [] : getScreenshotMessages(threadId),
      hasMoreOlder: false,
    };
  }

  if (!isAuthSkipped) {
    try {
      const { data, error } = await supabase.rpc("get_thread_messages_page", {
        selected_thread_id: threadId,
        page_limit: limit,
        before_created_at: beforeCreatedAt,
      });

      if (!error && data) {
        return parseThreadMessagesPage(
          normalizeThreadMessageRows(
            data as Array<Record<string, unknown>>,
            true,
          ),
          limit,
        );
      }
    } catch {
      // Fall back to direct table queries below.
    }
  }

  return fetchThreadMessagesPageFallback(threadId, limit, beforeCreatedAt);
}

export async function fetchThreadMessagesSince(
  threadId: string,
  sinceCreatedAt: string,
): Promise<ChatMessageRecord[]> {
  if (isScreenshotMode) {
    return [];
  }

  let rows: ChatMessageRecord[] = [];

  try {
    const { data, error } = await supabase
      .from("chat_messages")
      .select(THREAD_MESSAGE_SELECT_FULL)
      .eq("thread_id", threadId)
      .gt("created_at", sinceCreatedAt)
      .order("created_at", { ascending: true })
      .limit(100);

    if (error) {
      throw error;
    }

    rows = normalizeThreadMessageRows(data ?? [], true);
  } catch {
    const { data, error } = await supabase
      .from("chat_messages")
      .select(THREAD_MESSAGE_SELECT_BASE)
      .eq("thread_id", threadId)
      .gt("created_at", sinceCreatedAt)
      .order("created_at", { ascending: true })
      .limit(100);

    if (error) {
      throw error;
    }

    rows = normalizeThreadMessageRows(data ?? [], false);
  }

  rows = await filterHiddenMessages(rows);
  return withCachedMediaUrls(rows);
}

export async function fetchDeliveredMessageTimestamps(
  messageIds: string[],
): Promise<Map<string, string>> {
  if (!messageIds.length || isScreenshotMode) {
    return new Map();
  }

  try {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("id, delivered_at")
      .in("id", messageIds)
      .not("delivered_at", "is", null);

    if (error || !data) {
      return new Map();
    }

    return new Map(
      data.map((r: { id: string; delivered_at: string }) => [
        r.id,
        r.delivered_at,
      ]),
    );
  } catch {
    return new Map();
  }
}

export async function fetchThreadMessages(threadId: string) {
  try {
    const { data, error } = await supabase.rpc("get_thread_messages", {
      selected_thread_id: threadId,
    });

    if (error) {
      throw error;
    }

    return withCachedMediaUrls((data ?? []) as ChatMessageRecord[]);
  } catch {
    // Fallback for local dev / partially applied DB migrations.
    // If the RPC does not exist (or its signature changed), we still want the
    // chat screen to load.
  }

  const senderId = await requireUserId();

  // Best-effort: try to load reply/deleted fields. If those columns are not
  // present yet, fall back to the older base column set.
  let selectedMessages: ChatMessageRecord[] = [];
  try {
    const { data, error } = await supabase
      .from("chat_messages")
      .select(
        "id, thread_id, sender_id, body, media_path, media_bucket, media_mime_type, created_at, delivered_at, reply_to_message_id, deleted_at, deleted_by",
      )
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true });

    if (error) {
      throw error;
    }

    selectedMessages = (data ?? []).map((m) => ({
      ...m,
      reply_to_message_id: m.reply_to_message_id ?? null,
      deleted_at: m.deleted_at ?? null,
      deleted_by: m.deleted_by ?? null,
      media_url: undefined,
    }));
  } catch {
    const { data, error } = await supabase
      .from("chat_messages")
      .select(
        "id, thread_id, sender_id, body, media_path, media_bucket, media_mime_type, created_at, delivered_at",
      )
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true });

    if (error) {
      throw error;
    }

    selectedMessages = (data ?? []).map((m) => ({
      ...m,
      reply_to_message_id: null,
      deleted_at: null,
      deleted_by: null,
      media_url: undefined,
    }));
  }

  // Best-effort hide filtering ("delete for me")
  try {
    const ids = selectedMessages.map((m) => m.id);

    if (ids.length) {
      const { data: hides } = await supabase
        .from("chat_message_hides")
        .select("message_id")
        .eq("user_id", senderId)
        .in("message_id", ids);

      const hiddenIds = new Set((hides ?? []).map((h) => h.message_id));
      selectedMessages = selectedMessages.filter((m) => !hiddenIds.has(m.id));
    }
  } catch {
    // Ignore if the table doesn't exist yet.
  }

  return withCachedMediaUrls(selectedMessages);
}

export async function upsertDirectThread(targetUserId: string) {
  if (isScreenshotMode) {
    return `thread-${targetUserId}`;
  }

  const { data, error } = await supabase.rpc("upsert_direct_thread", {
    target_user_id: targetUserId,
  });

  if (error) {
    throw error;
  }

  return data as string;
}

export async function markThreadRead(threadId: string) {
  if (isScreenshotMode) {
    return;
  }

  const { error } = await supabase.rpc("mark_thread_read", {
    selected_thread_id: threadId,
  });

  if (error) {
    throw error;
  }
}

export async function acknowledgeIncomingMessages(threadId?: string) {
  if (isScreenshotMode) {
    return;
  }

  const { error } = await supabase.rpc("acknowledge_incoming_messages", {
    selected_thread_id: threadId ?? null,
  });

  if (error) {
    throw error;
  }
}

export async function sendTextMessage(
  threadId: string,
  body: string,
  replyToMessageId?: string | null,
) {
  const senderId = await requireUserId();
  const trimmed = body.trim();

  if (!trimmed) {
    throw new Error("Message cannot be empty.");
  }

  const { error: rpcError } = await supabase.rpc("send_chat_message", {
    selected_thread_id: threadId,
    message_body: trimmed,
    reply_to_message_id: replyToMessageId ?? null,
  });

  if (!rpcError) {
    return;
  }

  const { error } = await supabase.from("chat_messages").insert({
    thread_id: threadId,
    sender_id: senderId,
    body: trimmed,
    reply_to_message_id: replyToMessageId ?? null,
  });

  if (error) {
    throw formatMessagingError(rpcError ?? error, "Unable to send your message.");
  }
}

function formatMessagingError(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message?: string }).message ?? "").trim();
    if (message) {
      return new Error(message);
    }
  }

  return new Error(fallback);
}

export async function hideChatMessage(messageId: string) {
  const userId = await requireUserId();

  try {
    const { error } = await supabase.rpc("hide_chat_message", {
      selected_message_id: messageId,
    });

    if (error) {
      throw error;
    }
  } catch (rpcError) {
    // Fallback: if the RPC isn't available yet, hide locally via table insert.
    // (Requires `chat_message_hides` to exist and RLS policy to allow inserts
    // for the current user.)
    const { error } = await supabase.from("chat_message_hides").insert({
      message_id: messageId,
      user_id: userId,
    });

    if (error) {
      throw rpcError;
    }
  }
}

export async function editChatMessage(messageId: string, body: string) {
  const senderId = await requireUserId();
  const trimmed = body.trim();

  if (!trimmed) {
    throw new Error("Message cannot be empty.");
  }

  const { error: rpcError } = await supabase.rpc("edit_chat_message", {
    selected_message_id: messageId,
    message_body: trimmed,
  });

  if (!rpcError) {
    return;
  }

  const { data, error } = await supabase
    .from("chat_messages")
    .update({ body: trimmed })
    .eq("id", messageId)
    .eq("sender_id", senderId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    throw formatMessagingError(rpcError ?? error, "Unable to edit this message.");
  }

  if (!data) {
    throw new Error("Unable to edit this message.");
  }
}

function isDeletedMessage(message: ChatMessageRecord) {
  return !!message.deleted_at;
}

export function filterVisibleThreadMessages(messages: ChatMessageRecord[]) {
  return messages.filter((message) => !isDeletedMessage(message));
}

export function canEditChatMessage(message: ChatMessageRecord) {
  if (isDeletedMessage(message)) {
    return false;
  }

  if (message.media_path) {
    return false;
  }

  if (parseLocationMessage(message.body)) {
    return false;
  }

  return !!message.body?.trim();
}

export async function deleteChatMessageForEveryone(messageId: string) {
  const userId = await requireUserId();

  try {
    const { error } = await supabase.rpc("delete_chat_message_for_everyone", {
      selected_message_id: messageId,
    });

    if (error) {
      throw error;
    }
  } catch (rpcError) {
    const { error } = await supabase
      .from("chat_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", userId);

    if (error) {
      throw formatMessagingError(
        rpcError ?? error,
        "Unable to delete this message.",
      );
    }
  }
}

function getExtensionFromFilename(name: string) {
  const extension = name.split(".").pop()?.toLowerCase();
  return extension || "bin";
}

async function readUriArrayBuffer(uri: string) {
  try {
    const file = new ExpoFile(uri);
    return await file.arrayBuffer();
  } catch {
    try {
      const response = await fetch(uri);

      if (!response.ok) {
        throw new Error("fetch failed");
      }

      return await response.arrayBuffer();
    } catch {
      throw new Error("Unable to read the selected file from your device.");
    }
  }
}

async function uploadThreadFile(
  threadId: string,
  params: { uri: string; mimeType: string; extension: string },
) {
  const objectPath = `${threadId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${params.extension}`;
  const file = await readUriArrayBuffer(params.uri);

  const { error } = await supabase.storage
    .from(CHAT_MEDIA_BUCKET)
    .upload(objectPath, file, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  return {
    media_bucket: CHAT_MEDIA_BUCKET,
    media_path: objectPath,
    media_mime_type: params.mimeType,
  };
}

async function uploadThreadImage(
  threadId: string,
  asset: ImagePicker.ImagePickerAsset,
) {
  return uploadThreadFile(threadId, {
    uri: asset.uri,
    mimeType: asset.mimeType ?? "image/jpeg",
    extension: getExtensionFromAsset(asset),
  });
}

async function insertThreadMessage(
  threadId: string,
  payload: {
    body?: string | null;
    media_bucket?: string;
    media_path?: string;
    media_mime_type?: string;
  },
) {
  const senderId = await requireUserId();

  const { error } = await supabase.from("chat_messages").insert({
    thread_id: threadId,
    sender_id: senderId,
    body: payload.body ?? null,
    media_bucket: payload.media_bucket ?? null,
    media_path: payload.media_path ?? null,
    media_mime_type: payload.media_mime_type ?? null,
  });

  if (error) {
    throw error;
  }
}

export async function pickChatImage(allowsEditing = false) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error("Photo access is required to attach media.");
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing,
    quality: 0.86,
  });

  if (result.canceled || !result.assets.length) {
    return null;
  }

  return result.assets[0];
}

export async function sendChatImage(
  threadId: string,
  asset: ImagePicker.ImagePickerAsset,
) {
  const upload = await uploadThreadImage(threadId, asset);
  await insertThreadMessage(threadId, upload);
  return true;
}

export async function pickAndSendImage(threadId: string) {
  const asset = await pickChatImage(false);

  if (!asset) {
    return false;
  }

  return sendChatImage(threadId, asset);
}

export async function pickAndSendVideo(threadId: string) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error("Photo access is required to attach videos.");
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["videos"],
    allowsEditing: false,
    quality: 0.86,
  });

  if (result.canceled || !result.assets.length) {
    return false;
  }

  const asset = result.assets[0];
  const extension =
    asset.fileName?.split(".").pop()?.toLowerCase() ??
    (asset.mimeType === "video/quicktime" ? "mov" : "mp4");
  const upload = await uploadThreadFile(threadId, {
    uri: asset.uri,
    mimeType: asset.mimeType ?? "video/mp4",
    extension,
  });

  await insertThreadMessage(threadId, upload);
  await saveVideoToCache(asset.uri, upload.media_path);
  return true;
}

export async function pickAndSendDocument(threadId: string) {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets.length) {
    return false;
  }

  const asset = result.assets[0];
  const upload = await uploadThreadFile(threadId, {
    uri: asset.uri,
    mimeType: asset.mimeType ?? "application/octet-stream",
    extension: getExtensionFromFilename(asset.name),
  });

  await insertThreadMessage(threadId, {
    ...upload,
    body: asset.name,
  });
  return true;
}

export async function sendLocationMessage(
  threadId: string,
  coords: ChatLocationPayload,
) {
  await sendTextMessage(threadId, encodeLocationMessage(coords));
  return true;
}

export async function toggleFollow(
  targetUserId: string,
  shouldFollow: boolean,
) {
  const viewerId = await requireUserId();

  if (shouldFollow) {
    const { error } = await supabase.from("follows").insert({
      follower_id: viewerId,
      following_id: targetUserId,
    });

    if (error) {
      throw error;
    }

    return;
  }

  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", viewerId)
    .eq("following_id", targetUserId);

  if (error) {
    throw error;
  }
}

export async function syncDeviceContacts() {
  const permission = await requestContactsPermissionsAsync();

  if (!permission.granted) {
    throw new Error("Contacts permission was denied.");
  }

  const contacts = await Contact.getAllDetails(
    [
      ContactField.FULL_NAME,
      ContactField.GIVEN_NAME,
      ContactField.MIDDLE_NAME,
      ContactField.FAMILY_NAME,
      ContactField.PHONES,
    ],
  );

  const contactMap = new Map<string, SyncedContactPayload>();

  for (const contact of contacts) {
    const label =
      contact.fullName?.trim() ||
      [contact.givenName, contact.middleName, contact.familyName]
        .filter(Boolean)
        .join(" ")
        .trim();

    if (!label || !contact.phones?.length) {
      continue;
    }

    for (const phone of contact.phones) {
      const normalized = normalizePhoneNumber(phone.number ?? "");

      if (!normalized) {
        continue;
      }

      const phoneHash = await hashPhoneNumber(normalized);

      if (!contactMap.has(phoneHash)) {
        contactMap.set(phoneHash, {
          display_name: label,
          phone_hash: phoneHash,
          phone_last4: getPhoneLast4(normalized),
        });
      }
    }
  }

  const payload = [...contactMap.values()];

  const { error } = await supabase.rpc("sync_contacts", {
    entries: payload,
  });

  if (error) {
    throw error;
  }

  return payload.length;
}

export function subscribeToInbox(onChange: () => void) {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const debouncedOnChange = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      onChange();
    }, 500);
  };

  const channel = supabase
    .channel(`inbox-${Date.now()}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "chat_messages" },
      debouncedOnChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "chat_threads" },
      debouncedOnChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "chat_favourites" },
      debouncedOnChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "chat_thread_members" },
      debouncedOnChange,
    )
    .subscribe();

  return channel;
}

export function subscribeToThread(
  threadId: string,
  onChange: (meta?: { table?: string; eventType?: string }) => void,
) {
  const channel = supabase
    .channel(`thread-${threadId}-${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "chat_messages",
        filter: `thread_id=eq.${threadId}`,
      },
      (payload) =>
        onChange({ table: "chat_messages", eventType: payload.eventType }),
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "chat_thread_members",
        filter: `thread_id=eq.${threadId}`,
      },
      (payload) =>
        onChange({
          table: "chat_thread_members",
          eventType: payload.eventType,
        }),
    )
    .subscribe();

  return channel;
}

export function unsubscribeChannel(channel: RealtimeChannel | null) {
  if (!channel) {
    return;
  }

  void supabase.removeChannel(channel);
}
