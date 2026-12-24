import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Alert,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  TouchableWithoutFeedback,
  FlatList,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { createVoiceSpace, fetchPublicLiveSpaces, joinSpace } from '@/lib/voice-spaces';
import { supabase } from '@/lib/supabase';
import type { VoiceSpaceWithHost } from '@/types/voice-space';
import { SpaceCard } from '@/components/voice-space/space-card';

export default function VoiceSpacesDiscoveryScreen() {
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();

  const [spaces, setSpaces] = useState<VoiceSpaceWithHost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  const subRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // ── Load spaces ────────────────────────────────────────────
  const loadSpaces = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchPublicLiveSpaces();
      setSpaces(data as VoiceSpaceWithHost[]);
    } catch (err: any) {
      console.warn('[Discovery] load error', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Subscribe to real-time voice_spaces changes
  useEffect(() => {
    void loadSpaces();

    const sub = supabase
      .channel('vs-discovery')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'voice_spaces' },
        () => void loadSpaces()
      )
      .subscribe();

    subRef.current = sub;
    return () => {
      void supabase.removeChannel(sub);
    };
  }, [loadSpaces]);

  // ── Join a space ───────────────────────────────────────────
  const handleJoin = useCallback(
    async (spaceId: string) => {
      try {
        await joinSpace(spaceId);
        router.push(`/voice-space/${spaceId}` as never);
      } catch (err: any) {
        Alert.alert('Cannot join', err?.message ?? 'Failed to join the space');
      }
    },
    [router]
  );

  // ── Create a space ─────────────────────────────────────────
  const handleCreate = useCallback(async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      const space = await createVoiceSpace(title.trim(), isPublic);
      setCreateVisible(false);
      setTitle('');
      router.push(`/voice-space/${space.id}` as never);
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Failed to create space');
    } finally {
      setCreating(false);
    }
  }, [title, isPublic, router]);

  return (
    <View style={[styles.container, { paddingTop: top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Spaces</Text>
        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => setCreateVisible(true)}
          accessibilityLabel="Start a new Space"
        >
          <Ionicons name="add" size={18} color={theme.colors.text} />
          <Text style={styles.createBtnText}>Start</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
        </View>
      ) : spaces.length === 0 ? (
        <View style={styles.centered}>
          <Ionicons name="radio-outline" size={56} color={theme.colors.textMuted} />
          <Text style={styles.emptyTitle}>No Live Spaces</Text>
          <Text style={styles.emptyBody}>
            Be the first to start a voice space!
          </Text>
          <TouchableOpacity
            style={styles.emptyCreateBtn}
            onPress={() => setCreateVisible(true)}
          >
            <Text style={styles.emptyCreateText}>Start a Space</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={spaces}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <SpaceCard space={item} onJoin={handleJoin} />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSpaces(true)}
              tintColor={theme.colors.accent}
            />
          }
        />
      )}

      {/* Create Space Modal */}
      <Modal
        visible={createVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setCreateVisible(false)}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>
        <View style={styles.createSheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Start a Space</Text>

          <Text style={styles.inputLabel}>What do you want to talk about?</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter a title…"
            placeholderTextColor={theme.colors.textMuted}
            value={title}
            onChangeText={setTitle}
            maxLength={100}
            returnKeyType="done"
            autoFocus
          />

          {/* Public / Private toggle */}
          <View style={styles.toggleRow}>
            <Ionicons
              name={isPublic ? 'globe-outline' : 'lock-closed-outline'}
              size={18}
              color={theme.colors.textMuted}
            />
            <Text style={styles.toggleLabel}>{isPublic ? 'Public' : 'Private (invite only)'}</Text>
            <TouchableOpacity
              style={[styles.toggle, isPublic && styles.toggleActive]}
              onPress={() => setIsPublic((v) => !v)}
            >
              <View style={[styles.toggleThumb, isPublic && styles.toggleThumbActive]} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.startBtn, (!title.trim() || creating) && styles.startBtnDisabled]}
            onPress={handleCreate}
            disabled={!title.trim() || creating}
          >
            {creating ? (
              <ActivityIndicator size="small" color={theme.colors.text} />
            ) : (
              <>
                <Ionicons name="radio" size={18} color={theme.colors.text} />
                <Text style={styles.startBtnText}>Start Space</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </Modal>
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
    paddingVertical: theme.spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  headerTitle: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.radius.pill,
  },
  createBtnText: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    fontWeight: '700',
  },
  list: {
    padding: theme.spacing.md,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
  },
  emptyTitle: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  emptyBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  emptyCreateBtn: {
    marginTop: theme.spacing.md,
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
  },
  emptyCreateText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.overlay,
  },
  createSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    padding: theme.spacing.xl,
    paddingBottom: 48,
    gap: theme.spacing.md,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: theme.colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: theme.spacing.xs,
  },
  sheetTitle: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
    textAlign: 'center',
  },
  inputLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 14,
    color: theme.colors.text,
    ...theme.typeScale.body,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  toggleLabel: {
    flex: 1,
    ...theme.typeScale.subhead,
    color: theme.colors.text,
  },
  toggle: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.surface,
    padding: 3,
    justifyContent: 'center',
  },
  toggleActive: {
    backgroundColor: theme.colors.accent,
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.colors.textMuted,
  },
  toggleThumbActive: {
    backgroundColor: theme.colors.text,
    alignSelf: 'flex-end',
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.accent,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    marginTop: theme.spacing.xs,
  },
  startBtnDisabled: {
    opacity: 0.4,
  },
  startBtnText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
});
