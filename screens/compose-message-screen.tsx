import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { ScreenShell } from "@/components/screen-shell";
import { theme } from "@/constants/theme";
import { fetchPeopleDirectory, upsertDirectThread } from "@/lib/messaging";
import type { DirectoryPerson } from "@/types/messaging";

export default function ComposeMessageScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<DirectoryPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingThreadId, setCreatingThreadId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const people = await fetchPeopleDirectory();
        if (!cancelled) {
          setUsers(people);
        }
      } catch {
        // silent
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter(
      (u) =>
        `${u.full_name} ${u.username}`.toLowerCase().includes(needle),
    );
  }, [query, users]);

  async function handleSelect(person: DirectoryPerson) {
    if (creatingThreadId) return;
    setCreatingThreadId(person.profile_id);
    try {
      const threadId = person.existing_thread_id ?? (await upsertDirectThread(person.profile_id));
      router.replace({
        pathname: "/messages/[id]",
        params: {
          id: threadId,
          peerId: person.profile_id,
          peerName: person.full_name,
          peerUsername: person.username,
          peerAvatar: person.avatar_path ?? "",
        },
      });
    } catch {
      // error handling could show a toast
    } finally {
      setCreatingThreadId(null);
    }
  }

  return (
    <ScreenShell edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>New Message</Text>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.closeButton}>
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
            autoFocus
          />
          {query.trim() ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close" size={16} color={theme.colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.listArea}>
          {loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.colors.accent} />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.profile_id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  {query.trim()
                    ? "No users found."
                    : "No users available to message."}
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => void handleSelect(item)}
                  disabled={creatingThreadId === item.profile_id}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                    creatingThreadId === item.profile_id && styles.rowDisabled,
                  ]}
                >
                  <Avatar uri={item.avatar_path ?? ""} label={item.full_name} size={44} />
                  <View style={styles.rowText}>
                    <Text numberOfLines={1} style={styles.rowName}>
                      {item.full_name}
                    </Text>
                    <Text numberOfLines={1} style={styles.rowHandle}>
                      @{item.username}
                    </Text>
                  </View>
                  {creatingThreadId === item.profile_id ? (
                    <ActivityIndicator size="small" color={theme.colors.accent} />
                  ) : (
                    <Ionicons name="chatbubble-outline" size={18} color={theme.colors.textMuted} />
                  )}
                </Pressable>
              )}
            />
          )}
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  title: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  closeButton: { padding: 4 },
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
  listArea: { flex: 1 },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  rowPressed: { opacity: 0.8 },
  rowDisabled: { opacity: 0.6 },
  rowText: { flex: 1, gap: 2 },
  rowName: { ...theme.typeScale.bodyStrong, color: theme.colors.text },
  rowHandle: { ...theme.typeScale.subhead, color: theme.colors.textMuted },
  emptyText: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
    textAlign: "center",
    paddingTop: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
  },
});