import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { theme } from "@/constants/theme";
import {
  fetchContactMatches,
  fetchInboxThreads,
  fetchPeopleDirectory,
  upsertDirectThread,
} from "@/lib/messaging";
import {
  sharePostExternally,
  sharePostToThread,
  showShareError,
} from "@/lib/share-post";
import type { InboxThread } from "@/types/messaging";
import type { Post } from "@/types/posts";

type ShareRecipient = {
  id: string;
  name: string;
  username: string;
  avatar: string | null;
  threadId: string | null;
};

type SharePostPickerModalProps = {
  visible: boolean;
  post: Post;
  onClose: () => void;
};

export function SharePostPickerModal({
  visible,
  post,
  onClose,
}: SharePostPickerModalProps) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [recipients, setRecipients] = useState<ShareRecipient[]>([]);
  const [loading, setLoading] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const loadRecipients = useCallback(async () => {
    setLoading(true);
    try {
      const [threads, contacts, people] = await Promise.all([
        fetchInboxThreads(),
        fetchContactMatches(),
        fetchPeopleDirectory(),
      ]);

      const map = new Map<string, ShareRecipient>();

      for (const thread of threads) {
        map.set(thread.peer_id, threadToRecipient(thread));
      }

      for (const contact of contacts) {
        if (!map.has(contact.profile_id)) {
          map.set(contact.profile_id, {
            id: contact.profile_id,
            name: contact.full_name,
            username: contact.username,
            avatar: contact.avatar_path,
            threadId: contact.existing_thread_id,
          });
        }
      }

      for (const person of people) {
        if (!map.has(person.profile_id)) {
          map.set(person.profile_id, {
            id: person.profile_id,
            name: person.full_name,
            username: person.username,
            avatar: person.avatar_path,
            threadId: person.existing_thread_id,
          });
        }
      }

      setRecipients(
        [...map.values()].sort((a, b) => a.name.localeCompare(b.name)),
      );
    } catch (error) {
      showShareError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      setQuery("");
      return;
    }
    void loadRecipients();
  }, [visible, loadRecipients]);

  const filteredRecipients = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return recipients;
    }
    return recipients.filter((recipient) =>
      `${recipient.name} ${recipient.username}`.toLowerCase().includes(needle),
    );
  }, [query, recipients]);

  async function handleSelect(recipient: ShareRecipient) {
    if (sharingId) {
      return;
    }

    setSharingId(recipient.id);
    try {
      const threadId =
        recipient.threadId ?? (await upsertDirectThread(recipient.id));
      await sharePostToThread(threadId, post);
      onClose();
      router.push({ pathname: "/messages/[id]", params: { id: threadId } });
    } catch (error) {
      showShareError(error);
    } finally {
      setSharingId(null);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Share in Messages</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={theme.colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search people"
            placeholderTextColor={theme.colors.textMuted}
            style={styles.searchInput}
          />
        </View>

        <View style={styles.listArea}>
          {loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.colors.accent} />
            </View>
          ) : (
            <FlatList
              data={filteredRecipients}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  No conversations yet. Follow someone or sync contacts to share
                  posts in Messages.
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => void handleSelect(item)}
                  disabled={sharingId === item.id}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                    sharingId === item.id && styles.rowDisabled,
                  ]}
                >
                  <Avatar uri={item.avatar ?? ""} label={item.name} size={48} />
                  <View style={styles.rowText}>
                    <Text numberOfLines={1} style={styles.rowName}>
                      {item.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.rowHandle}>
                      @{item.username}
                    </Text>
                  </View>
                  {sharingId === item.id ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.accent}
                    />
                  ) : (
                    <Ionicons
                      name="paper-plane-outline"
                      size={20}
                      color={theme.colors.accent}
                    />
                  )}
                </Pressable>
              )}
            />
          )}
        </View>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(bottom, theme.spacing.md) },
          ]}
        >
          <Pressable
            onPress={() => {
              void sharePostExternally(post)
                .then(() => onClose())
                .catch(showShareError);
            }}
            disabled={!!sharingId}
            style={({ pressed }) => [
              styles.externalShareButton,
              pressed && styles.rowPressed,
              !!sharingId && styles.rowDisabled,
            ]}
          >
            <Ionicons
              name="share-outline"
              size={20}
              color={theme.colors.text}
            />
            <Text style={styles.externalShareLabel}>Share to other apps</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function threadToRecipient(thread: InboxThread): ShareRecipient {
  return {
    id: thread.peer_id,
    name: thread.peer_name,
    username: thread.peer_username,
    avatar: thread.peer_avatar_path,
    threadId: thread.thread_id,
  };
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
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  title: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  closeButton: {
    padding: 4,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchInput: {
    flex: 1,
    ...theme.typeScale.body,
    color: theme.colors.text,
    padding: 0,
  },
  listArea: {
    flex: 1,
  },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  footer: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  externalShareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  externalShareLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  rowPressed: {
    opacity: 0.8,
  },
  rowDisabled: {
    opacity: 0.6,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  rowHandle: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  emptyText: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
    textAlign: "center",
    paddingTop: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
  },
});
