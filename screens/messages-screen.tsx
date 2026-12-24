import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { IncomingCallOverlay } from "@/components/incoming-call-overlay";
import { MessageStatusIcon } from "@/components/message-status-icon";
import { ScreenShell } from "@/components/screen-shell";
import { Stories } from "@/components/stories";
import { theme } from "@/constants/theme";
import { formatLocationPreview } from "@/lib/chat-location";
import { useAuth } from "@/hooks/use-auth";
import { useTabBarSpacing } from "@/hooks/use-tab-bar-spacing";
import { useVoiceCall } from "@/hooks/use-voice-call";
import { getAuthUserId } from "@/lib/auth-session";
import { getThreadLastMessageDeliveryStatus } from "@/lib/message-status";
import {
    acknowledgeIncomingMessages,
    fetchContactMatches,
    fetchInboxThreads,
    fetchPeopleDirectory,
    isPendingInboxThread,
    mergeContactMatchesIntoThreads,
    mergeFollowerDirectoryIntoThreads,
    subscribeToInbox,
    syncDeviceContacts,
    toggleChatFavourite,
    unsubscribeChannel,
    upsertDirectThread,
} from "@/lib/messaging";
import { isSupabaseConfigured } from "@/lib/supabase";
import { formatThreadTimestamp } from "@/lib/time";
import type { ContactMatch, DirectoryPerson, InboxThread } from "@/types/messaging";

type ThreadPreview = {
  peerName: string;
  peerUsername: string;
  peerAvatar?: string | null;
};

const TABS = [
  "All",
  "Unread",
  "Followers",
  "Favourite",
  "Phonebook contacts",
] as const;
type TabValue = (typeof TABS)[number];

const EMPTY_STATE: Record<TabValue, { title: string; body: string }> = {
  All: {
    title: "No conversations yet",
    body: "When you send or receive messages, they will appear here.",
  },
  Unread: {
    title: "No unread messages",
    body: "You're all caught up. New unread chats will show up here.",
  },
  Followers: {
    title: "No followers yet",
    body: "When someone follows you, they will appear here so you can start a chat.",
  },
  Favourite: {
    title: "No favourite chats",
    body: "Long press a chat and choose Add to Favourite to pin it here.",
  },
  "Phonebook contacts": {
    title: "No phonebook matches yet",
    body: "Sync your contacts to find people from your phonebook who are already on the app.",
  },
};

export default function MessagesScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const currentUserId = profile?.id ?? getAuthUserId();
  const { contentBottomPadding } = useTabBarSpacing();
  const [selectedTab, setSelectedTab] = useState<TabValue>("All");
  const [query, setQuery] = useState("");
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [answeringCall, setAnsweringCall] = useState(false);
  const [decliningCall, setDecliningCall] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const { incomingCall, answerCall, declineCall } = useVoiceCall();

  const directoryRef = useRef<DirectoryPerson[]>([]);
  const contactsRef = useRef<ContactMatch[]>([]);

  const loadData = useCallback(async (showSpinner = false, skipDirectory = false) => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    if (showSpinner) {
      setLoading(true);
    }

    try {
      const directoryPromise = skipDirectory
        ? Promise.resolve(directoryRef.current)
        : fetchPeopleDirectory().catch(() => [] as DirectoryPerson[]);
      const contactsPromise = skipDirectory
        ? Promise.resolve(contactsRef.current)
        : fetchContactMatches().catch(() => [] as ContactMatch[]);

      const [nextThreads, directory, contacts] = await Promise.all([
        fetchInboxThreads(),
        directoryPromise,
        contactsPromise,
      ]);

      if (!skipDirectory) {
        directoryRef.current = directory;
        contactsRef.current = contacts;
      }

      const withFollowers = mergeFollowerDirectoryIntoThreads(
        nextThreads,
        directory,
      );
      setThreads(mergeContactMatchesIntoThreads(withFollowers, contacts));
      await acknowledgeIncomingMessages();
      setFeedback(null);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to load your inbox right now.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(true);
    if (!isSupabaseConfigured) {
      return;
    }
    const channel = subscribeToInbox(() => {
      void loadData(false, true);
    });
    return () => unsubscribeChannel(channel);
  }, [loadData]);

  const filteredThreads = useMemo(() => {
    const searched = threads.filter((thread) => {
      if (!deferredQuery) return true;
      return `${thread.peer_name} ${thread.peer_username} ${thread.last_message_preview ?? ""}`
        .toLowerCase()
        .includes(deferredQuery);
    });

    switch (selectedTab) {
      case "Unread":
        return searched.filter((thread) => thread.unread_count > 0);
      case "Followers":
        return searched.filter((thread) => thread.followed_by);
      case "Favourite":
        return searched.filter((thread) => thread.is_favourite);
      case "Phonebook contacts":
        return searched.filter((thread) => thread.is_contact);
      case "All":
      default:
        return searched;
    }
  }, [deferredQuery, selectedTab, threads]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadData();
  }

  async function handleSyncContacts() {
    setSyncingContacts(true);
    try {
      const syncedCount = await syncDeviceContacts();
      await loadData();
      setFeedback(
        syncedCount
          ? `Synced ${syncedCount} contacts.`
          : "No matching phone contacts were found yet.",
      );
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "Contact sync failed.",
      );
    } finally {
      setSyncingContacts(false);
    }
  }

  async function handleOpenThread(
    targetUserId: string,
    existingThreadId?: string | null,
    preview?: ThreadPreview,
  ) {
    setBusyId(targetUserId);
    try {
      const stableExistingId =
        existingThreadId && !isPendingInboxThread(existingThreadId)
          ? existingThreadId
          : null;
      const threadId =
        stableExistingId ?? (await upsertDirectThread(targetUserId));

      if (!threadId || isPendingInboxThread(String(threadId))) {
        throw new Error("Unable to open this conversation.");
      }

      // Always pass peer fields so Expo Router cannot keep a previous chat's
      // peerName/peerId when opening the next conversation.
      router.push({
        pathname: "/messages/[id]",
        params: {
          id: String(threadId),
          peerId: String(targetUserId),
          peerName: preview?.peerName ?? "",
          peerUsername: preview?.peerUsername ?? "",
          peerAvatar: preview?.peerAvatar ?? "",
        },
      });
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "Unable to open this thread.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleFavourite(thread: InboxThread) {
    setBusyId(thread.peer_id);
    try {
      await toggleChatFavourite(thread.peer_id, thread.is_favourite);
      await loadData();
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to update favourite.",
      );
    } finally {
      setBusyId(null);
    }
  }

  function handleLongPressThread(thread: InboxThread) {
    Alert.alert(thread.peer_name, undefined, [
      {
        text: thread.is_favourite ? "Remove from Favourite" : "Add to Favourite",
        onPress: () => {
          void handleToggleFavourite(thread);
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handleAnswerIncoming() {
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

  async function handleDeclineIncoming() {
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

  const isBusy = loading && !threads.length;
  const trimmedQuery = query.trim();

  return (
    <ScreenShell edges={["top"]}>
      {/* Incoming call overlay */}
      {incomingCall ? (
        <IncomingCallOverlay
          call={incomingCall}
          onAnswer={handleAnswerIncoming}
          onDecline={handleDeclineIncoming}
          isAnswering={answeringCall}
          isDeclining={decliningCall}
        />
      ) : null}

      <View style={styles.container}>
        {/* Minimal Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push("/messages/compose")}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="create-outline" size={18} color={theme.colors.text} />
            </Pressable>
            <Pressable
              onPress={handleSyncContacts}
              disabled={syncingContacts}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={syncingContacts ? "sync" : "sync-outline"}
                size={18}
                color={theme.colors.text}
                style={syncingContacts ? { opacity: 0.6 } : {}}
              />
            </Pressable>
          </View>
        </View>

        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.accent}
              progressBackgroundColor={theme.colors.surface}
            />
          }
          contentContainerStyle={[
            styles.content,
            { paddingBottom: contentBottomPadding },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Stories */}
          <View style={styles.storiesContainer}>
            <Stories />
          </View>

          {/* Search Bar */}
          <View style={styles.searchBarContainer}>
            <View style={styles.searchBar}>
              <Ionicons
                name="search-outline"
                size={18}
                color={theme.colors.textMuted}
              />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search messages"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.searchInput}
              />
              {trimmedQuery ? (
                <Pressable
                  onPress={() => setQuery("")}
                  style={({ pressed }) => [
                    styles.clearButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={16}
                    color={theme.colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Filter Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {TABS.map((item) => {
              const active = item === selectedTab;
              return (
                <Pressable
                  key={item}
                  onPress={() => setSelectedTab(item)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    active && styles.filterChipActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterLabel,
                      active && styles.filterLabelActive,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {!isSupabaseConfigured ? (
            <InfoCard
              title="Supabase setup needed"
              body="Add your Expo public Supabase keys and run the schema in supabase/schema.sql before testing chats."
            />
          ) : null}

          {feedback ? (
            <InfoCard title="Status" body={feedback} compact />
          ) : null}

          {isBusy ? (
            <View style={styles.loadingPanel}>
              <ActivityIndicator size="small" color={theme.colors.accent} />
              <Text style={styles.loadingText}>Loading messages...</Text>
            </View>
          ) : null}

          {!isBusy
            ? renderThreadList(
                filteredThreads,
                selectedTab,
                busyId,
                handleOpenThread,
                handleLongPressThread,
                {
                  syncingContacts,
                  onSyncContacts: handleSyncContacts,
                },
                currentUserId,
              )
            : null}
        </ScrollView>
      </View>
    </ScreenShell>
  );
}

function renderThreadList(
  items: InboxThread[],
  tab: TabValue,
  busyId: string | null,
  onOpen: (
    targetUserId: string,
    existingThreadId?: string | null,
    preview?: ThreadPreview,
  ) => Promise<void>,
  onLongPress: (thread: InboxThread) => void,
  phonebookActions?: {
    syncingContacts: boolean;
    onSyncContacts: () => void;
  },
  currentUserId?: string | null,
) {
  if (!items.length) {
    const empty = EMPTY_STATE[tab];
    return (
      <InfoCard title={empty.title} body={empty.body}>
        {tab === "Phonebook contacts" && phonebookActions ? (
          <Pressable
            onPress={phonebookActions.onSyncContacts}
            disabled={phonebookActions.syncingContacts}
            style={({ pressed }) => [
              styles.inlineAction,
              phonebookActions.syncingContacts && styles.buttonDisabled,
              pressed && !phonebookActions.syncingContacts && styles.pressed,
            ]}
          >
            {phonebookActions.syncingContacts ? (
              <ActivityIndicator size="small" color={theme.colors.white} />
            ) : (
              <Text style={styles.inlineActionLabel}>Sync phonebook</Text>
            )}
          </Pressable>
        ) : null}
      </InfoCard>
    );
  }

  return items.map((thread, index) => {
    const deliveryStatus = getThreadLastMessageDeliveryStatus(
      thread,
      currentUserId,
    );

    return (
      <Animated.View
        key={`${thread.thread_id}:${thread.peer_id}`}
        entering={FadeInDown.delay(index * 40).duration(260)}
      >
      <Pressable
        onPress={() => {
          const {
            peer_id: peerId,
            thread_id: threadId,
            peer_name: peerName,
            peer_username: peerUsername,
            peer_avatar_path: peerAvatar,
          } = thread;
          onOpen(
            peerId,
            isPendingInboxThread(threadId) ? null : threadId,
            {
              peerName,
              peerUsername,
              peerAvatar,
            },
          );
        }}
        onLongPress={() => onLongPress(thread)}
        delayLongPress={320}
        disabled={busyId === thread.peer_id}
        style={({ pressed }) => [styles.rowCard, pressed && styles.pressed]}
      >
        <View style={styles.avatarPlate}>
          <Avatar
            uri={thread.peer_avatar_path ?? ""}
            label={thread.peer_name}
            size={40}
          />
        </View>
        <View style={styles.rowContent}>
          <View style={styles.rowTop}>
            <View style={styles.rowTitleGroup}>
              <View style={styles.rowTitleText}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {thread.peer_name}
                </Text>
                {thread.contact_label &&
                thread.contact_label !== thread.peer_name ? (
                  <Text numberOfLines={1} style={styles.rowContactLabel}>
                    {thread.contact_label}
                  </Text>
                ) : null}
              </View>
              {thread.is_favourite ? (
                <Ionicons
                  name="star"
                  size={12}
                  color={theme.colors.accent}
                  style={styles.favouriteIcon}
                />
              ) : null}
              {tab === "Phonebook contacts" ? (
                <Ionicons
                  name="call-outline"
                  size={12}
                  color={theme.colors.textMuted}
                  style={styles.favouriteIcon}
                />
              ) : null}
            </View>
            <Text style={styles.rowMeta}>
              {formatThreadTimestamp(thread.last_message_at) || ""}
            </Text>
          </View>
          <View style={styles.rowBottom}>
            <View style={styles.messagePreviewContainer}>
              {deliveryStatus && !isPendingInboxThread(thread.thread_id) ? (
                <MessageStatusIcon
                  status={deliveryStatus}
                  tone="other"
                  size={14}
                  style={{ marginRight: 4, marginLeft: 0 }}
                />
              ) : null}
              <Text numberOfLines={1} style={styles.rowBody}>
                {formatLocationPreview(thread.last_message_preview) ??
                  thread.last_message_preview ??
                  (thread.followed_by && !thread.last_message_preview
                    ? "Tap to start a chat"
                    : thread.is_contact && !thread.last_message_preview
                      ? "Tap to message"
                      : "")}
              </Text>
            </View>
            {thread.unread_count ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>{thread.unread_count}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
  });
}

function InfoCard({
  title,
  body,
  compact = false,
  children,
}: {
  title: string;
  body: string;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.infoCard, compact && styles.infoCardCompact]}>
      <Text style={styles.infoTitle}>{title}</Text>
      <Text style={styles.infoBody}>{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: theme.colors.text,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
  },
  syncButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
  },
  storiesContainer: { paddingVertical: theme.spacing.xxs },
  searchBarContainer: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    minHeight: 34,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    color: theme.colors.text,
    paddingVertical: 6,
  },
  clearButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  filterRow: {
    flexDirection: "row",
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterChipActive: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  filterLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    color: theme.colors.textSecondary,
  },
  filterLabelActive: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500",
    color: theme.colors.white,
  },
  content: { paddingHorizontal: theme.spacing.md, gap: theme.spacing.xs },
  infoCard: {
    gap: theme.spacing.xs,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.lg,
  },
  infoCardCompact: { padding: theme.spacing.md },
  infoTitle: { ...theme.typeScale.bodyStrong, color: theme.colors.text },
  infoBody: { ...theme.typeScale.subhead, color: theme.colors.textSecondary },
  inlineAction: {
    marginTop: theme.spacing.sm,
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
  },
  inlineActionLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  loadingPanel: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: theme.spacing.xxl,
    gap: theme.spacing.sm,
  },
  loadingText: { ...theme.typeScale.subhead, color: theme.colors.textMuted },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    backgroundColor: "transparent",
  },
  avatarPlate: {
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    paddingVertical: 6,
  },
  rowContent: {
    flex: 1,
    justifyContent: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
    paddingVertical: 10,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  rowTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginRight: 8,
  },
  favouriteIcon: { marginTop: 1 },
  rowTitleText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: theme.colors.text,
  },
  rowContactLabel: {
    fontSize: 11,
    lineHeight: 14,
    color: theme.colors.textMuted,
    marginTop: 1,
  },
  rowHandle: {
    fontSize: 13,
    lineHeight: 17,
    color: theme.colors.textMuted,
  },
  rowMetaStack: { alignItems: "flex-end", gap: 8 },
  rowMeta: { ...theme.typeScale.caption, color: theme.colors.textMuted },
  rowBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  messagePreviewContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 16,
  },
  rowBody: {
    fontSize: 13,
    lineHeight: 17,
    color: theme.colors.textMuted,
    flex: 1,
  },
  rowFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing.sm,
    marginTop: 2,
  },
  unreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: "#25D366",
  },
  unreadText: { fontSize: 10, fontWeight: "bold", color: "#111B21" },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing.xs,
  },
  tag: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagDefault: { backgroundColor: theme.colors.accentSoft },
  tagSubtle: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  tagLabel: { ...theme.typeScale.caption },
  tagLabelDefault: { color: theme.colors.accent },
  tagLabelSubtle: { color: theme.colors.textSecondary },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  secondaryButton: {
    minWidth: 96,
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  secondaryButtonActive: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.white,
  },
  secondaryButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  secondaryButtonLabelActive: { color: theme.colors.background },
  primaryButton: {
    minWidth: 96,
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  primaryButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  buttonDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.82 },
});
