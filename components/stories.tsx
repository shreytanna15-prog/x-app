import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, ActivityIndicator } from 'react-native';

import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { fetchStories, createStory, subscribeToStories } from '@/lib/stories';
import { supabase } from '@/lib/supabase';
import type { Story } from '@/types/stories';

import { Avatar } from './avatar';

export function Stories() {
  const router = useRouter();
  const { profile } = useAuth();
  const [stories, setStories] = useState<Story[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const loadStories = async () => {
    try {
      const data = await fetchStories();
      setStories(data);
    } catch (error) {
      console.error('Failed to load stories:', error);
    }
  };

  useEffect(() => {
    void loadStories();

    const channel = subscribeToStories(() => {
      void loadStories();
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const handleAddStory = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return;

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.8,
      });

      if (result.canceled || !result.assets.length) return;

      setIsUploading(true);
      await createStory(result.assets[0]);
      await loadStories();
    } catch (error) {
      console.error('Error creating story:', error);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        horizontal
        data={stories}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.storyItem}>
            <Pressable style={styles.avatarContainer} onPress={handleAddStory} disabled={isUploading}>
              <Avatar uri={profile?.avatar_path ?? ''} label={profile?.full_name} size={48} />
              <View style={styles.addButton}>
                {isUploading ? (
                  <ActivityIndicator size="small" color={theme.colors.white} />
                ) : (
                  <Ionicons name="add" size={14} color={theme.colors.white} />
                )}
              </View>
            </Pressable>
            <Text style={styles.username} numberOfLines={1}>
              Your Story
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.storyItem}
            onPress={() => router.push({ pathname: '/story/[id]', params: { id: item.id } })}>
            <View style={styles.avatarOutline}>
              <Avatar uri={item.image_url ?? ''} label={item.profiles?.full_name} size={48} />
            </View>
            <Text style={styles.username} numberOfLines={1}>
              {item.profiles?.full_name.split(' ')[0]}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    paddingVertical: theme.spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  listContent: {
    paddingHorizontal: theme.spacing.md,
    gap: 12,
  },
  storyItem: {
    alignItems: 'center',
    width: 56,
    gap: 4,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarOutline: {
    padding: 2,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: theme.colors.accent,
  },
  addButton: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.accent,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  username: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    textAlign: 'center',
    width: '100%',
  },
});
