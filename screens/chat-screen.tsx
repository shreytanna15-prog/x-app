import { Ionicons } from "@expo/vector-icons";
import type { RealtimeChannel } from "@supabase/supabase-js";
import * as Haptics from "expo-haptics";
import type { ImagePickerAsset } from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Keyboard,
    KeyboardAvoidingView,
    LayoutAnimation,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    UIManager,
    View,
} from "react-native";

import { Avatar } from "@/components/avatar";
import {
    ChatAttachmentSheet,
    type ChatAttachmentOption,
} from "@/components/chat-attachment-sheet";
import { ChatImageCropModal } from "@/components/chat-image-crop-modal";
import { ChatImagePreviewModal } from "@/components/chat-image-preview-modal";
import { ChatLocationPickerModal } from "@/components/chat-location-picker-modal";
import { ChatMessageActionsSheet } from "@/components/chat-message-actions-sheet";
import { IncomingCallOverlay } from "@/components/incoming-call-overlay";
import { MessageBubble } from "@/components/message-bubble";
import { ScreenShell } from "@/components/screen-shell";
import { theme } from "@/constants/theme";
import { useAndroidKeyboardLift } from "@/hooks/use-android-keyboard-lift";
import { useAuth } from "@/hooks/use-auth";
import { usePeerPresence } from "@/hooks/use-peer-presence";
import { useSafeBottomInset } from "@/hooks/use-safe-bottom-inset";
import { useVoiceCall } from "@/hooks/use-voice-call";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function animateMessageListChange() {
  LayoutAnimation.configureNext({
    duration: 220,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.easeInEaseOut,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}
import { prefetchThreadVideos } from "@/lib/chat-media";
import { preserveMessageMediaUrls } from "@/lib/message-media";
import {
    acknowledgeIncomingMessages,
    canEditChatMessage,
    deleteChatMessageForEveryone,
    editChatMessage,
    fetchDeliveredMessageTimestamps,
    fetchThreadDetail,
    fetchThreadMessagesPage,
    fetchThreadMessagesSince,
    filterVisibleThreadMessages,
    isOptimisticChatMessageId,
    markThreadRead,
    pickAndSendDocument,
    pickAndSendVideo,
    pickChatImage,
    resolveThreadMessageMediaUrls,
    sendChatImage,
    sendLocationMessage,
    sendTextMessage,
    subscribeToThread,
    THREAD_MESSAGES_PAGE_SIZE,
    unsubscribeChannel,
} from "@/lib/messaging";
import type { ChatMessageRecord, ThreadDetail } from "@/types/messaging";

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
});

type ChatRouteParams = {
  id?: string | string[];
  peerId?: string | string[];
  peerName?: string | string[];
  peerUsername?: string | string[];
  peerAvatar?: string | string[];
};

function normalizeRouteParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function threadDetailFromParams(
  threadId: string,
  params: {
    peerId?: string;
    peerName?: string;
    peerUsername?: string;
    peerAvatar?: string;
  },
): ThreadDetail | null {
  if (!params.peerName || !params.peerId) {
    return null;
  }

  return {
    thread_id: threadId,
    thread_kind: "mutual_follow",
    peer_id: params.peerId,
    peer_name: params.peerName,
    peer_username: params.peerUsername ?? "",
    peer_avatar_path: params.peerAvatar || null,
    is_contact: false,
    is_mutual_follow: false,
    can_message: true,
    peer_last_read_at: null,
    peer_last_seen_at: null,
  };
}

function mergeThreadMessages(
  previous: ChatMessageRecord[],
  incoming: ChatMessageRecord[],
) {
  const incomingThreadId = incoming.find((message) => message.thread_id)
    ?.thread_id;
  // Drop leftovers from another conversation when merging async results.
  const scopedPrevious = incomingThreadId
    ? previous.filter(
        (message) =>
          message.thread_id === incomingThreadId ||
          message.id.startsWith("local-"),
      )
    : previous;

  const incomingWithMedia = preserveMessageMediaUrls(scopedPrevious, incoming);
  const incomingIds = new Set(incoming.map((message) => message.id));

  const remainingPrevious = scopedPrevious.filter(
    (message) => !incomingIds.has(message.id),
  );

  const optimistic = remainingPrevious.filter(
    (message) =>
      message.id.startsWith("local-") &&
      !incomingWithMedia.some(
        (nextMessage) =>
          nextMessage.sender_id === message.sender_id &&
          nextMessage.body === message.body &&
          Math.abs(
            new Date(nextMessage.created_at).getTime() -
              new Date(message.created_at).getTime(),
          ) < 15000,
      ),
  );

  const stablePrevious = remainingPrevious.filter(
    (message) => !message.id.startsWith("local-"),
  );

  return [...incomingWithMedia, ...stablePrevious, ...optimistic]
    .sort(
      (left, right) =>
        new Date(left.created_at).getTime() -
        new Date(right.created_at).getTime(),
    )
    .filter((message) => !message.deleted_at);
}

function resolveLoadedMessageMedia(
  setMessages: Dispatch<SetStateAction<ChatMessageRecord[]>>,
  loadedMessages: ChatMessageRecord[],
  isCurrentThread: () => boolean,
) {
  void resolveThreadMessageMediaUrls(loadedMessages).then((resolvedMessages) => {
    if (!isCurrentThread() || !resolvedMessages.length) {
      return;
    }
    setMessages((previous) => mergeThreadMessages(previous, resolvedMessages));
  });
}

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<ChatRouteParams>();
  const id = normalizeRouteParam(params.id);
  const routePeer = useMemo(
    () => ({
      peerId: normalizeRouteParam(params.peerId),
      peerName: normalizeRouteParam(params.peerName),
      peerUsername: normalizeRouteParam(params.peerUsername),
      peerAvatar: normalizeRouteParam(params.peerAvatar),
    }),
    [params.peerAvatar, params.peerId, params.peerName, params.peerUsername],
  );
  const { profile } = useAuth();
  const composerBottomInset = useSafeBottomInset(theme.spacing.xs);
  const androidKeyboardLift = useAndroidKeyboardLift();
  const [detail, setDetail] = useState<ThreadDetail | null>(() =>
    id ? threadDetailFromParams(id, routePeer) : null,
  );
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draft, setDraft] = useState("");
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [initiatingCall, setInitiatingCall] = useState(false);
  const [answeringCall, setAnsweringCall] = useState(false);
  const [decliningCall, setDecliningCall] = useState(false);
  const [attachmentSheetVisible, setAttachmentSheetVisible] = useState(false);
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [pendingImage, setPendingImage] = useState<ImagePickerAsset | null>(null);
  const [imageCropVisible, setImageCropVisible] = useState(false);
  /** iOS only: drop home-indicator padding while KAV is lifting the layout. */
  const [iosKeyboardOpen, setIosKeyboardOpen] = useState(false);
  /** Only enable FlatList MVCP while prepending older pages — always-on blanks the list after deletes. */
  const [preserveScrollOnPrepend, setPreserveScrollOnPrepend] = useState(false);
  /** Id only — never hold a live list-item object (shared refs can blank UI). */
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const [emptyAfterDelete, setEmptyAfterDelete] = useState(false);
  const listRef = useRef<FlatList<ChatMessageRecord>>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const sendingRef = useRef(false);
  const shouldStickToBottomRef = useRef(true);
  const messagesRef = useRef<ChatMessageRecord[]>([]);
  const hasMoreOlderRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const initialLoadDoneRef = useRef(false);
  const syncingRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prependAnchorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deletingRef = useRef(false);
  const activeThreadIdRef = useRef<string | null>(id ?? null);
  const loadGenerationRef = useRef(0);
  const loadInitialThreadRef = useRef<
    ((threadId: string, requestId: number) => Promise<void>) | null
  >(null);
  const scheduleLatestSyncRef = useRef<
    ((options?: { includeDetail?: boolean }) => void) | null
  >(null);

  const {
    incomingCall,
    initiateCall,
    answerCall,
    declineCall,
  } = useVoiceCall();
  const { isOnline: peerIsOnline, label: peerPresenceLabel } = usePeerPresence(
    detail?.peer_id,
    detail?.peer_last_seen_at,
  );

  const isActiveThread = useCallback(
    (threadId: string) => activeThreadIdRef.current === threadId,
    [],
  );

  const scrollToLatest = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated });
    });
  }, []);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" = "success") => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ message, tone });
      toastTimerRef.current = setTimeout(() => {
        toastTimerRef.current = null;
        setToast(null);
      }, 2200);
    },
    [],
  );

  const applyMessagePage = useCallback(
    (
      page: { messages: ChatMessageRecord[]; hasMoreOlder: boolean },
      threadId: string,
    ) => {
      if (!isActiveThread(threadId)) {
        return;
      }

      const nextMessages = filterVisibleThreadMessages(page.messages).filter(
        (message) => !message.thread_id || message.thread_id === threadId,
      );
      setMessages(nextMessages);
      messagesRef.current = nextMessages;
      setHasMoreOlder(page.hasMoreOlder);
      hasMoreOlderRef.current = page.hasMoreOlder;
      if (nextMessages.length) {
        setEmptyAfterDelete(false);
        void prefetchThreadVideos(nextMessages);
        resolveLoadedMessageMedia(setMessages, nextMessages, () =>
          isActiveThread(threadId),
        );
      }
    },
    [isActiveThread],
  );

  const loadInitialThread = useCallback(
    async (threadId: string, requestId: number) => {
      setLoadingMessages(true);

      try {
        const [nextDetail, page] = await Promise.all([
          fetchThreadDetail(threadId),
          fetchThreadMessagesPage(threadId, {
            limit: THREAD_MESSAGES_PAGE_SIZE,
          }),
        ]);

        if (
          requestId !== loadGenerationRef.current ||
          !isActiveThread(threadId)
        ) {
          return;
        }

        if (nextDetail) {
          setDetail(nextDetail);
        }

        applyMessagePage(page, threadId);
        setFeedback(null);
        shouldStickToBottomRef.current = true;

        if (page.messages.length) {
          void acknowledgeIncomingMessages(threadId);
          void markThreadRead(threadId);
        }
      } catch (error) {
        if (
          requestId !== loadGenerationRef.current ||
          !isActiveThread(threadId)
        ) {
          return;
        }
        setFeedback(
          error instanceof Error
            ? error.message
            : "Unable to load this chat right now.",
        );
      } finally {
        if (
          requestId === loadGenerationRef.current &&
          isActiveThread(threadId)
        ) {
          initialLoadDoneRef.current = true;
          setLoadingMessages(false);
        }
      }
    },
    [applyMessagePage, isActiveThread],
  );

  const syncLatestMessages = useCallback(
    async (options: { includeDetail?: boolean } = {}) => {
      if (!id || syncingRef.current) {
        return;
      }

      const threadId = id;
      syncingRef.current = true;

      try {
        const latestMessage = messagesRef.current.at(-1);

        if (!latestMessage) {
          const page = await fetchThreadMessagesPage(threadId, {
            limit: THREAD_MESSAGES_PAGE_SIZE,
          });
          if (!isActiveThread(threadId)) {
            return;
          }
          const visiblePageMessages = filterVisibleThreadMessages(page.messages);

          // Always apply so soft-deleted-only pages clear the thread instead of
          // leaving stale rows that FlatList can fail to render after a delete.
          applyMessagePage(page, threadId);

          if (visiblePageMessages.length) {
            shouldStickToBottomRef.current = true;
            void acknowledgeIncomingMessages(threadId);
            void markThreadRead(threadId);
          }

          if (options.includeDetail) {
            const nextDetail = await fetchThreadDetail(threadId);
            if (nextDetail && isActiveThread(threadId)) {
              setDetail(nextDetail);
            }
          }

          return;
        }

        const requests: [
          Promise<ThreadDetail | null> | null,
          Promise<ChatMessageRecord[]>,
        ] = [
          options.includeDetail ? fetchThreadDetail(threadId) : null,
          fetchThreadMessagesSince(threadId, latestMessage.created_at),
        ];

        const [nextDetail, incoming] = await Promise.all([
          requests[0] ?? Promise.resolve(null),
          requests[1],
        ]);

        if (!isActiveThread(threadId)) {
          return;
        }

        if (nextDetail) {
          setDetail(nextDetail);
        }

        const pendingDeliveredIds = messagesRef.current
          .filter((m) => m.sender_id === profile?.id && !m.delivered_at)
          .map((m) => m.id);

        if (pendingDeliveredIds.length > 0) {
          const deliveryMap = await fetchDeliveredMessageTimestamps(
            pendingDeliveredIds,
          );
          if (deliveryMap.size > 0 && isActiveThread(threadId)) {
            setMessages((previous) => {
              const updated = previous.map((m) =>
                deliveryMap.has(m.id)
                  ? { ...m, delivered_at: deliveryMap.get(m.id)! }
                  : m,
              );
              messagesRef.current = updated;
              return updated;
            });
          }
        }

        if (!incoming.length) {
          return;
        }

        if (!isActiveThread(threadId)) {
          return;
        }

        setMessages((previous) => {
          const merged = mergeThreadMessages(previous, incoming);
          messagesRef.current = merged;
          return merged;
        });

        if (shouldStickToBottomRef.current) {
          scrollToLatest(true);
        }

        void prefetchThreadVideos(incoming);
        void markThreadRead(threadId);
        resolveLoadedMessageMedia(setMessages, incoming, () =>
          isActiveThread(threadId),
        );
      } catch {
        // Background sync should stay silent.
      } finally {
        syncingRef.current = false;
      }
    },
    [applyMessagePage, id, isActiveThread, profile?.id, scrollToLatest],
  );

  const scheduleLatestSync = useCallback(
    (options?: { includeDetail?: boolean }) => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }

      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void syncLatestMessages(options);
      }, 250);
    },
    [syncLatestMessages],
  );

  loadInitialThreadRef.current = loadInitialThread;
  scheduleLatestSyncRef.current = scheduleLatestSync;

  const loadOlderMessages = useCallback(async () => {
    if (!id || loadingOlderRef.current || !hasMoreOlderRef.current) {
      return;
    }

    const threadId = id;
    const oldestMessage = messagesRef.current[0];
    if (!oldestMessage) {
      return;
    }

    loadingOlderRef.current = true;
    setLoadingOlder(true);
    setPreserveScrollOnPrepend(true);
    shouldStickToBottomRef.current = false;

    if (prependAnchorTimerRef.current) {
      clearTimeout(prependAnchorTimerRef.current);
      prependAnchorTimerRef.current = null;
    }

    try {
      const page = await fetchThreadMessagesPage(threadId, {
        limit: THREAD_MESSAGES_PAGE_SIZE,
        beforeCreatedAt: oldestMessage.created_at,
      });

      if (!isActiveThread(threadId)) {
        return;
      }

      setMessages((previous) => {
        const merged = mergeThreadMessages(previous, page.messages);
        messagesRef.current = merged;
        return merged;
      });
      setHasMoreOlder(page.hasMoreOlder);
      hasMoreOlderRef.current = page.hasMoreOlder;
      resolveLoadedMessageMedia(setMessages, page.messages, () =>
        isActiveThread(threadId),
      );
    } catch (error) {
      if (!isActiveThread(threadId)) {
        return;
      }
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to load older messages.",
      );
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
      // Keep MVCP briefly so the prepend anchor can settle, then disable it.
      prependAnchorTimerRef.current = setTimeout(() => {
        prependAnchorTimerRef.current = null;
        setPreserveScrollOnPrepend(false);
      }, 120);
    }
  }, [id, isActiveThread]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (Platform.OS === "ios") {
      const showSub = Keyboard.addListener("keyboardWillShow", () => {
        setIosKeyboardOpen(true);
        shouldStickToBottomRef.current = true;
        scrollToLatest(true);
      });
      const hideSub = Keyboard.addListener("keyboardWillHide", () => {
        setIosKeyboardOpen(false);
      });

      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }

    if (androidKeyboardLift <= 0) {
      return;
    }

    shouldStickToBottomRef.current = true;
    scrollToLatest(true);
  }, [androidKeyboardLift, scrollToLatest]);

  useEffect(() => {
    if (!id) {
      activeThreadIdRef.current = null;
      return;
    }

    const threadId = id;
    // One generation token per bind — do not bump again inside the loader.
    const requestId = ++loadGenerationRef.current;
    activeThreadIdRef.current = threadId;
    initialLoadDoneRef.current = false;
    syncingRef.current = false;
    sendingRef.current = false;
    shouldStickToBottomRef.current = true;
    messagesRef.current = [];
    hasMoreOlderRef.current = false;
    loadingOlderRef.current = false;

    setMessages([]);
    setDetail(threadDetailFromParams(threadId, routePeer));
    setDraft("");
    setEditingMessageId(null);
    setActionMessageId(null);
    setDeletingMessageId(null);
    setFeedback(null);
    setEmptyAfterDelete(false);
    setHasMoreOlder(false);
    setLoadingOlder(false);
    setLoadingMessages(true);
    setPreserveScrollOnPrepend(false);
    setAttachmentSheetVisible(false);
    setLocationPickerVisible(false);
    setPendingImage(null);
    setImageCropVisible(false);

    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }

    void loadInitialThreadRef.current?.(threadId, requestId);

    unsubscribeChannel(channelRef.current);
    channelRef.current = subscribeToThread(threadId, () => {
      if (activeThreadIdRef.current === threadId) {
        scheduleLatestSyncRef.current?.({ includeDetail: true });
      }
    });

    return () => {
      // Invalidate in-flight work for this bind so a slow response cannot
      // leave the next conversation stuck on "Loading messages...".
      if (loadGenerationRef.current === requestId) {
        loadGenerationRef.current += 1;
      }
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      if (prependAnchorTimerRef.current) {
        clearTimeout(prependAnchorTimerRef.current);
        prependAnchorTimerRef.current = null;
      }
      unsubscribeChannel(channelRef.current);
      channelRef.current = null;
    };
  }, [
    id,
    routePeer.peerId,
    routePeer.peerName,
    routePeer.peerUsername,
    routePeer.peerAvatar,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!shouldStickToBottomRef.current) {
      return;
    }

    const timeout = setTimeout(() => {
      scrollToLatest(true);
    }, 80);

    return () => clearTimeout(timeout);
  }, [messages.length, scrollToLatest]);

  const currentUserId = profile?.id;
  const visibleMessages = useMemo(
    () => filterVisibleThreadMessages(messages),
    [messages],
  );
  const actionMessage = useMemo(
    () =>
      actionMessageId
        ? (messages.find((message) => message.id === actionMessageId) ?? null)
        : null,
    [actionMessageId, messages],
  );
  const isThreadEmpty = !loadingMessages && visibleMessages.length === 0;
  const keyboardOpen =
    Platform.OS === "android" ? androidKeyboardLift > 0 : iosKeyboardOpen;
  // When the keyboard is open it replaces the system nav / home indicator, so
  // only keep a small gap. Otherwise pad by the real bottom safe inset.
  const composerPaddingBottom = keyboardOpen
    ? theme.spacing.xs
    : composerBottomInset;

  function clearEditingState() {
    setEditingMessageId(null);
  }

  function startEditingMessage(message: ChatMessageRecord) {
    if (!canEditChatMessage(message)) {
      return;
    }

    setEditingMessageId(message.id);
    setDraft(message.body ?? "");
    setFeedback(null);
  }

  function handleMessageLongPress(message: ChatMessageRecord, isOwn: boolean) {
    if (!isOwn || message.deleted_at || deletingRef.current) {
      return;
    }

    if (isOptimisticChatMessageId(message.id)) {
      showToast("Message still sending");
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Keyboard.dismiss();
    // Id only — opening/closing the sheet must never mutate message content.
    setActionMessageId(message.id);
  }

  function closeMessageActions() {
    if (deletingRef.current) {
      return;
    }
    setActionMessageId(null);
  }

  async function handleDeleteMessage(messageId: string) {
    if (deletingRef.current) {
      return;
    }

    const snapshotMessage = messagesRef.current.find(
      (message) => message.id === messageId,
    );
    if (!snapshotMessage) {
      setActionMessageId(null);
      return;
    }

    // Close the sheet before list mutation so Modal dismiss + LayoutAnimation
    // never share a frame (Android can blank bubble Text).
    setActionMessageId(null);
    deletingRef.current = true;
    setDeletingMessageId(messageId);

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    // Disable MVCP before mutating the list — keeping it on while removing rows
    // can leave FlatList scrolled into empty space (blank chat).
    setPreserveScrollOnPrepend(false);
    if (prependAnchorTimerRef.current) {
      clearTimeout(prependAnchorTimerRef.current);
      prependAnchorTimerRef.current = null;
    }

    const previousMessages = messagesRef.current;
    const nextMessages = previousMessages.filter(
      (message) => message.id !== messageId && !message.deleted_at,
    );
    const remainingCount = nextMessages.length;

    animateMessageListChange();
    messagesRef.current = nextMessages;
    setMessages(nextMessages);

    if (editingMessageId === messageId) {
      clearEditingState();
      setDraft("");
    }

    setEmptyAfterDelete(remainingCount === 0);
    setFeedback(null);

    try {
      await deleteChatMessageForEveryone(messageId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast("Message deleted");
      scheduleLatestSync();

      requestAnimationFrame(() => {
        if (remainingCount === 0 || shouldStickToBottomRef.current) {
          scrollToLatest(false);
        }
      });
    } catch (error) {
      animateMessageListChange();
      messagesRef.current = previousMessages;
      setMessages(previousMessages);
      setEmptyAfterDelete(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to delete this message.",
      );
      showToast("Couldn't delete message", "error");
    } finally {
      deletingRef.current = false;
      setDeletingMessageId(null);
    }
  }

  async function handleSend() {
    const trimmedDraft = draft.trim();

    if (!id || !trimmedDraft || sendingRef.current) {
      return;
    }

    if (editingMessageId) {
      sendingRef.current = true;

      try {
        await editChatMessage(editingMessageId, trimmedDraft);
        setMessages((previous) => {
          const next = previous.map((message) =>
            message.id === editingMessageId
              ? { ...message, body: trimmedDraft }
              : message,
          );
          messagesRef.current = next;
          return next;
        });
        clearEditingState();
        setDraft("");
        setFeedback(null);
        scheduleLatestSync();
      } catch (error) {
        setFeedback(
          error instanceof Error
            ? error.message
            : "Unable to edit your message.",
        );
      } finally {
        sendingRef.current = false;
      }

      return;
    }

    const createdAt = new Date().toISOString();
    const optimisticMessage: ChatMessageRecord = {
      id: `local-${createdAt}`,
      thread_id: id,
      sender_id: profile?.id ?? "local-user",
      body: trimmedDraft,
      media_path: null,
      media_bucket: null,
      media_mime_type: null,
      created_at: createdAt,
      delivered_at: null,
      reply_to_message_id: null,
      deleted_at: null,
      deleted_by: null,
      media_url: null,
    };

    sendingRef.current = true;
    shouldStickToBottomRef.current = true;
    setEmptyAfterDelete(false);
    setMessages((previous) => [...previous, optimisticMessage]);
    setDraft("");
    scrollToLatest(false);

    try {
      await sendTextMessage(id, trimmedDraft);
      await markThreadRead(id);
      const page = await fetchThreadMessagesPage(id, {
        limit: THREAD_MESSAGES_PAGE_SIZE,
      });
      if (id && isActiveThread(id)) {
        applyMessagePage(page, id);
        setFeedback(null);
        scheduleLatestSync();
      }
    } catch (error) {
      setMessages((previous) =>
        previous.filter((message) => message.id !== optimisticMessage.id),
      );
      setDraft(trimmedDraft);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to send your message. Run supabase/skip-auth-messaging-write-migration.sql if you are using skip-auth.",
      );
    } finally {
      sendingRef.current = false;
    }
  }

  function handleAttach() {
    if (uploading) {
      return;
    }

    Keyboard.dismiss();
    setAttachmentSheetVisible(true);
  }

  async function handleAttachmentOption(option: ChatAttachmentOption) {
    if (!id) {
      return;
    }

    try {
      switch (option) {
        case "gallery": {
          const asset = await pickChatImage(false);
          if (asset) {
            setPendingImage(asset);
          }
          break;
        }
        case "location":
          setLocationPickerVisible(true);
          break;
        case "video":
        case "document": {
          setUploading(true);
          let sent = false;

          if (option === "video") {
            sent = await pickAndSendVideo(id);
          } else {
            sent = await pickAndSendDocument(id);
          }

          if (sent) {
            await markThreadRead(id);
            setFeedback(null);
          }
          setUploading(false);
          break;
        }
      }
    } catch (error) {
      setUploading(false);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to send this attachment.",
      );
    }
  }

  async function handleSendPendingImage() {
    if (!id || !pendingImage) {
      return;
    }

    setUploading(true);

    try {
      await sendChatImage(id, pendingImage);
      setPendingImage(null);
      await markThreadRead(id);
      setFeedback(null);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to send this photo.",
      );
    } finally {
      setUploading(false);
    }
  }

  function handleOpenImageCrop() {
    if (pendingImage) {
      setImageCropVisible(true);
    }
  }

  function handleImageCropped(asset: ImagePickerAsset) {
    setPendingImage(asset);
    setImageCropVisible(false);
  }

  async function handleSendLocation(coords: {
    latitude: number;
    longitude: number;
    label: string;
    address?: string;
  }) {
    if (!id) {
      return;
    }

    setUploading(true);

    try {
      await sendLocationMessage(id, coords);
      setLocationPickerVisible(false);
      await markThreadRead(id);
      setFeedback(null);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to send this location.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleInitiateCall() {
    if (!detail?.peer_id || initiatingCall) return;

    setInitiatingCall(true);
    try {
      const call = await initiateCall(detail.peer_id);
      router.push({
        pathname: "/voice-call/[id]" as any,
        params: { id: call.id },
      });
    } catch (error) {
      Alert.alert(
        "Call Failed",
        error instanceof Error
          ? error.message
          : "Unable to start the call right now.",
      );
    } finally {
      setInitiatingCall(false);
    }
  }

  async function handleAnswerCall() {
    if (!incomingCall || answeringCall) return;

    setAnsweringCall(true);
    try {
      await answerCall();
      router.push({
        pathname: "/voice-call/[id]" as any,
        params: { id: incomingCall.id },
      });
    } catch (error) {
      Alert.alert(
        "Answer Failed",
        error instanceof Error
          ? error.message
          : (error as any)?.message || "Unable to answer the call.",
      );
    } finally {
      setAnsweringCall(false);
    }
  }

  async function handleDeclineCall() {
    if (!incomingCall || decliningCall) return;

    setDecliningCall(true);
    try {
      await declineCall();
    } catch (error) {
      Alert.alert(
        "Decline Failed",
        error instanceof Error
          ? error.message
          : (error as any)?.message || "Unable to decline the call.",
      );
    } finally {
      setDecliningCall(false);
    }
  }

  if (!id) {
    return (
      <ScreenShell edges={["top"]}>
        <View style={[styles.emptyState, { paddingBottom: composerBottomInset }]}>
          <Text style={styles.emptyTitle}>Conversation unavailable</Text>
          <Pressable onPress={() => router.back()} style={styles.primaryButton}>
            <Text style={styles.primaryLabel}>Back</Text>
          </Pressable>
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell edges={["top"]}>
      {/* Incoming call overlay */}
      {incomingCall ? (
        <IncomingCallOverlay
          call={incomingCall}
          onAnswer={handleAnswerCall}
          onDecline={handleDeclineCall}
          isAnswering={answeringCall}
          isDeclining={decliningCall}
        />
      ) : null}

      {/*
        Android edge-to-edge: adjustResize does not shrink the root, so lift the
        whole chat column by the IME coverage. iOS keeps KeyboardAvoidingView.
      */}
      <View
        style={[
          styles.container,
          androidKeyboardLift > 0
            ? { paddingBottom: androidKeyboardLift }
            : null,
        ]}
      >
      <KeyboardAvoidingView
        style={styles.keyboardFlex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // ScreenShell already applies the top safe-area inset.
        keyboardVerticalOffset={0}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.headerIcon,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
          </Pressable>

          <View style={styles.headerIdentity}>
            <Avatar
              uri={detail?.peer_avatar_path ?? ""}
              label={detail?.peer_name ?? "User"}
              size={32}
            />
            <View style={styles.headerText}>
              <Text numberOfLines={1} style={styles.headerName}>
                {detail?.peer_name ?? "Loading..."}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.headerMeta,
                  peerIsOnline && styles.headerMetaOnline,
                ]}
              >
                {peerPresenceLabel || " "}
              </Text>
            </View>
          </View>

          {/* Voice call button */}
          {detail ? (
            <Pressable
              onPress={handleInitiateCall}
              disabled={initiatingCall}
              style={({ pressed }) => [
                styles.callButton,
                pressed && !initiatingCall && styles.pressed,
                initiatingCall && styles.actionDisabled,
              ]}
            >
              {initiatingCall ? (
                <ActivityIndicator size="small" color={theme.colors.success} />
              ) : (
                <Ionicons
                  name="call"
                  size={18}
                  color={theme.colors.success}
                />
              )}
            </Pressable>
          ) : null}
        </View>

        <FlatList
          ref={listRef}
          data={visibleMessages}
          keyExtractor={(item) => item.id}
          style={styles.messageList}
          onContentSizeChange={() => {
            if (shouldStickToBottomRef.current) {
              scrollToLatest(false);
            }
          }}
          onScroll={(event) => {
            const { contentOffset, contentSize, layoutMeasurement } =
              event.nativeEvent;
            const distanceFromBottom =
              contentSize.height - layoutMeasurement.height - contentOffset.y;
            shouldStickToBottomRef.current = distanceFromBottom < 96;
          }}
          scrollEventThrottle={16}
          onStartReached={() => {
            if (!initialLoadDoneRef.current || loadingMessages) {
              return;
            }
            void loadOlderMessages();
          }}
          onStartReachedThreshold={0.15}
          showsVerticalScrollIndicator={false}
          extraData={`${detail?.peer_last_read_at ?? ""}:${visibleMessages.length}:${editingMessageId ?? ""}:${actionMessageId ?? ""}`}
          contentContainerStyle={[
            styles.messagesContent,
            { paddingBottom: theme.spacing.lg },
            isThreadEmpty ? styles.messagesContentEmpty : null,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          maintainVisibleContentPosition={
            preserveScrollOnPrepend
              ? { minIndexForVisible: 0 }
              : undefined
          }
          ListHeaderComponent={
            <>
              {loadingOlder ? (
                <View style={styles.loadingOlder}>
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.accent}
                  />
                </View>
              ) : null}
              {detail ? (
                <View style={styles.introCard}>
                <View style={styles.introAvatarWrap}>
                  <Avatar
                    uri={detail.peer_avatar_path ?? ""}
                    label={detail.peer_name}
                    size={52}
                  />
                </View>
                <Text style={styles.profileName}>{detail.peer_name}</Text>
                <Text style={styles.profileHandle}>
                  @{detail.peer_username}
                </Text>
                <View style={styles.heroTagRow}>
                  <ThreadTag icon="chatbubble-outline" label="Direct message" />
                  {detail.is_contact ? (
                    <ThreadTag icon="call-outline" label="In contacts" />
                  ) : null}
                  {detail.is_mutual_follow ? (
                    <ThreadTag
                      icon="people-outline"
                      label="Follows each other"
                    />
                  ) : null}
                </View>
                <Text style={styles.profileMeta}>
                  Send a private message to @{detail.peer_username}.
                </Text>
              </View>
              ) : null}
            </>
          }
          ListEmptyComponent={
            loadingMessages ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="small" color={theme.colors.accent} />
                <Text style={styles.loadingLabel}>Loading messages...</Text>
              </View>
            ) : (
              <View style={styles.emptyThread}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons
                    name={
                      emptyAfterDelete
                        ? "chatbubble-ellipses-outline"
                        : "paper-plane-outline"
                    }
                    size={26}
                    color={theme.colors.textMuted}
                  />
                </View>
                <Text style={styles.emptyThreadTitle}>
                  {emptyAfterDelete ? "No messages" : "No messages yet"}
                </Text>
                <Text style={styles.emptyThreadBody}>
                  {emptyAfterDelete
                    ? "Deleted messages are removed for everyone in this chat. Send a new message anytime."
                    : "Say hello to start the conversation. Your messages stay private to this chat."}
                </Text>
              </View>
            )
          }
          renderItem={({ item, index }) => {
            const isOwn = item.sender_id === currentUserId;
            const previousMessage = visibleMessages[index - 1];
            const showAvatar =
              !isOwn && previousMessage?.sender_id !== item.sender_id;
            const showDateDivider =
              index === 0 ||
              !isSameConversationDay(
                previousMessage?.created_at ?? null,
                item.created_at,
              );
            const isFocused =
              editingMessageId === item.id || actionMessageId === item.id;

            return (
              <Pressable
                onLongPress={() => handleMessageLongPress(item, isOwn)}
                delayLongPress={320}
                disabled={!isOwn || deletingMessageId === item.id}
                // Avoid Android ripple lingering after the action sheet closes.
                android_ripple={{ color: "transparent" }}
                style={({ pressed }) => [
                  pressed && isOwn ? styles.messagePressFeedback : null,
                ]}
                accessibilityRole="button"
                accessibilityHint={
                  isOwn ? "Shows edit and delete actions" : undefined
                }
              >
                <View>
                  {showDateDivider ? (
                    <DateDivider label={formatConversationDay(item.created_at)} />
                  ) : null}
                  <MessageBubble
                    // Remount when focus/body changes so Android recovers if
                    // native Text was left blank after modal/selection dismiss.
                    key={`${item.id}:${item.body ?? ""}:${isFocused ? "1" : "0"}`}
                    message={item}
                    isOwn={isOwn}
                    showAvatar={showAvatar}
                    avatar={detail?.peer_avatar_path ?? ""}
                    peerLastReadAt={detail?.peer_last_read_at}
                    isSelected={isFocused}
                  />
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={
            <>
              {feedback ? (
                <View style={styles.feedbackCard}>
                  <Text style={styles.feedbackText}>{feedback}</Text>
                </View>
              ) : null}
              <View style={styles.listFooterSpacer} />
            </>
          }
        />

        {toast ? (
          <View
            pointerEvents="none"
            style={styles.toastWrap}
            accessibilityLiveRegion="polite"
          >
            <View style={styles.toast}>
              <Ionicons
                name={
                  toast.tone === "error"
                    ? "alert-circle"
                    : "checkmark-circle"
                }
                size={16}
                color={
                  toast.tone === "error"
                    ? theme.colors.danger
                    : theme.colors.success
                }
              />
              <Text style={styles.toastLabel}>{toast.message}</Text>
            </View>
          </View>
        ) : null}

        <View
          style={[
            styles.composerArea,
            { paddingBottom: composerPaddingBottom },
          ]}
        >
          {editingMessageId ? (
            <View style={styles.editingBanner}>
              <View style={styles.editingBannerText}>
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={theme.colors.accent}
                />
                <Text style={styles.editingBannerLabel}>Editing message</Text>
              </View>
              <Pressable
                onPress={() => {
                  clearEditingState();
                  setDraft("");
                }}
                style={({ pressed }) => [
                  styles.editingCancelButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.editingCancelLabel}>Cancel</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={styles.inputBar}>
            <Pressable
              onPress={handleAttach}
              disabled={uploading}
              style={({ pressed }) => [
                styles.attachButton,
                uploading && styles.actionDisabled,
                pressed && !uploading && styles.pressed,
              ]}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={theme.colors.text} />
              ) : (
                <Ionicons name="add" size={20} color={theme.colors.text} />
              )}
            </Pressable>

            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message"
              placeholderTextColor={theme.colors.textMuted}
              style={styles.input}
              multiline
            />

            <Pressable
              disabled={!draft.trim()}
              onPress={handleSend}
              style={({ pressed }) => [
                styles.sendButton,
                !draft.trim() && styles.actionDisabled,
                pressed && draft.trim() && styles.pressed,
              ]}
            >
              <Ionicons
                name={editingMessageId ? "checkmark" : "arrow-up"}
                size={18}
                color={theme.colors.white}
              />
            </Pressable>
          </View>
        </View>

        <ChatMessageActionsSheet
          visible={!!actionMessageId}
          canEdit={actionMessage ? canEditChatMessage(actionMessage) : false}
          deleting={!!deletingMessageId}
          onEdit={() => {
            if (actionMessage) {
              startEditingMessage(actionMessage);
            }
          }}
          onConfirmDelete={() => {
            if (actionMessageId) {
              void handleDeleteMessage(actionMessageId);
            }
          }}
          onClose={closeMessageActions}
        />

        <ChatAttachmentSheet
          visible={attachmentSheetVisible}
          onClose={() => setAttachmentSheetVisible(false)}
          onSelect={(option) => void handleAttachmentOption(option)}
        />

        <ChatLocationPickerModal
          visible={locationPickerVisible}
          sending={uploading}
          onClose={() => setLocationPickerVisible(false)}
          onSend={handleSendLocation}
        />

        <ChatImagePreviewModal
          visible={!!pendingImage && !imageCropVisible}
          asset={pendingImage}
          sending={uploading}
          onClose={() => setPendingImage(null)}
          onSend={handleSendPendingImage}
          onCrop={handleOpenImageCrop}
        />

        <ChatImageCropModal
          visible={imageCropVisible && !!pendingImage}
          asset={pendingImage}
          onClose={() => setImageCropVisible(false)}
          onCropped={handleImageCropped}
        />
      </KeyboardAvoidingView>
      </View>
    </ScreenShell>
  );
}

function DateDivider({ label }: { label: string }) {
  return (
    <View style={styles.dateDivider}>
      <View style={styles.dateLine} />
      <Text style={styles.dateLabel}>{label}</Text>
      <View style={styles.dateLine} />
    </View>
  );
}

function ThreadTag({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  return (
    <View style={styles.tag}>
      <Ionicons name={icon} size={11} color={theme.colors.accent} />
      <Text style={styles.tagLabel}>{label}</Text>
    </View>
  );
}

function isSameConversationDay(previous: string | null, next: string | null) {
  if (!previous || !next) {
    return false;
  }

  return new Date(previous).toDateString() === new Date(next).toDateString();
}

function formatConversationDay(value: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return "Today";
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  return dayFormatter.format(date);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  keyboardFlex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  callButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 186, 124, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(0, 186, 124, 0.3)",
  },
  headerIdentity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerName: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.colors.text,
  },
  headerMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: theme.colors.textMuted,
  },
  headerMetaOnline: {
    color: theme.colors.success,
  },
  loadingState: {
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xl,
  },
  loadingOlder: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: theme.spacing.sm,
  },
  loadingLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  messageList: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
  },
  messagesContentEmpty: {
    flexGrow: 1,
    justifyContent: "center",
  },
  introCard: {
    alignItems: "center",
    gap: 4,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
  },
  introAvatarWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 2,
  },
  profileName: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    color: theme.colors.text,
  },
  profileHandle: {
    fontSize: 13,
    lineHeight: 17,
    color: theme.colors.textMuted,
  },
  heroTagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  profileMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: theme.colors.textSecondary,
    textAlign: "center",
    maxWidth: 280,
    marginTop: 4,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
    color: theme.colors.accent,
  },
  dateDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  dateLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  dateLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
    color: theme.colors.textMuted,
  },
  feedbackCard: {
    marginTop: theme.spacing.sm,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.md,
  },
  feedbackText: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
  },
  footerSpacer: {
    height: theme.spacing.sm,
  },
  listFooterSpacer: {
    height: theme.spacing.md,
  },
  emptyThread: {
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.xxl,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.xs,
  },
  emptyThreadTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  emptyThreadBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
    maxWidth: 280,
  },
  toastWrap: {
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    maxWidth: 320,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  toastLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    fontWeight: "600",
  },
  messagePressFeedback: {
    opacity: 0.92,
  },
  composerArea: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
    backgroundColor: theme.colors.background,
  },
  editingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  editingBannerText: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
  },
  editingBannerLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.accent,
    fontWeight: "600",
  },
  editingCancelButton: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 4,
  },
  editingCancelLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textSecondary,
    fontWeight: "600",
  },
  lockedLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.warning,
    marginBottom: theme.spacing.xs,
    paddingHorizontal: 4,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  attachButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    maxHeight: 88,
    fontSize: 15,
    lineHeight: 20,
    color: theme.colors.text,
    paddingVertical: 6,
    paddingHorizontal: theme.spacing.xs,
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  actionDisabled: {
    opacity: 0.46,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.md,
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
    opacity: 0.8,
  },
});
