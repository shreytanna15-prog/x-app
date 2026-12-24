import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { theme } from '@/constants/theme';
import { fetchStories } from '@/lib/stories';
import type { Story } from '@/types/stories';

const { width, height } = Dimensions.get('window');

export default function StoryScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stories, setStories] = useState<Story[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await fetchStories();
        setStories(data);

        // Intial scroll to the selected story
        const index = data.findIndex((s) => s.id === id);
        if (index !== -1) {
          // Small delay to ensure FlatList is ready
          setTimeout(() => {
            flatListRef.current?.scrollToIndex({ index, animated: false });
          }, 50);
        }
      } catch (error) {
        console.error('Failed to load stories for viewer:', error);
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [id]);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={stories}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.storyPage}>
            <Image source={item.image_url} style={styles.fullImage} contentFit="cover" />

            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
              <View style={styles.userInfo}>
                <Avatar
                  uri={item.profiles?.avatar_path ?? ''}
                  label={item.profiles?.full_name}
                  size={40}
                />
                <Text style={styles.username}>{item.profiles?.full_name}</Text>
              </View>
              <Pressable onPress={() => router.back()} style={styles.closeButton}>
                <Ionicons name="close" size={28} color={theme.colors.white} />
              </Pressable>
            </View>
          </View>
        )}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  loading: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyPage: {
    width,
    height,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  username: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: -1, height: 1 },
    textShadowRadius: 10,
  },
  closeButton: {
    padding: 4,
  },
});
