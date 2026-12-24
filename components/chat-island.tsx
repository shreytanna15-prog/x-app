import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';
import { fetchInboxThreads, subscribeToInbox, unsubscribeChannel } from '@/lib/messaging';
import type { InboxThread } from '@/types/messaging';

import { Avatar } from './avatar';

type ChatIslandProps = {
  bottom?: number;
};

export function ChatIsland({ bottom = 0 }: ChatIslandProps) {
  const router = useRouter();
  const [threads, setThreads] = useState<InboxThread[]>([]);

  const loadThreads = async () => {
    try {
      const data = await fetchInboxThreads();
      const unread = data.filter((t) => t.unread_count > 0);
      setThreads(unread);
    } catch (error) {
      console.error('Failed to load inbox threads:', error);
    }
  };

  useEffect(() => {
    void loadThreads();

    const channel = subscribeToInbox(() => {
      void loadThreads();
    });

    return () => {
      unsubscribeChannel(channel);
    };
  }, []);

  if (threads.length === 0) return null;

  const displayThreads = threads.slice(0, 4);
  const hasMore = threads.length > 4;

  return (
    <View style={[styles.container, { bottom }]}>
      <View style={styles.island}>
        <Text style={styles.label}>Chats:</Text>
        <FlatList
          horizontal
          data={displayThreads}
          keyExtractor={(item) => item.thread_id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/messages/[id]', params: { id: item.thread_id } })
              }
              style={styles.chatItem}>
              <View style={styles.avatarContainer}>
                <Avatar uri={item.peer_avatar_path ?? ''} label={item.peer_name} size={34} />
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{item.unread_count}</Text>
                </View>
              </View>
            </Pressable>
          )}
          ListFooterComponent={
            hasMore ? (
              <Pressable onPress={() => router.push('/(tabs)/messages')} style={styles.moreButton}>
                <View style={styles.moreIconContainer}>
                  <Ionicons name="ellipsis-horizontal" size={20} color={theme.colors.text} />
                </View>
              </Pressable>
            ) : null
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: theme.spacing.lg, // Cover left side (with margin)
    right: theme.spacing.lg + 50 + 12, // Align to left of FAB
    zIndex: 100,
  },
  island: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 24, 28, 0.95)',
    height: 50, // Fixed to match FAB height
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 25, // Pill shape
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 12,
    ...theme.shadows.glow,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: theme.colors.text,
  },
  listContent: {
    gap: 8,
    alignItems: 'center',
  },
  chatItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
  },
  moreButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
  },
  moreIconContainer: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  avatarContainer: {
    position: 'relative',
    width: 34,
    height: 34,
  },
  badge: {
    position: 'absolute',
    right: -4,
    top: -2,
    backgroundColor: theme.colors.danger,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: '#16181C',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.colors.white,
  },
});


