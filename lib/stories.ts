import * as ImagePicker from 'expo-image-picker';

import type { Story } from '@/types/stories';

import { getExtensionFromAsset, readAssetArrayBuffer } from './media-upload';
import { isScreenshotMode } from '@/lib/auth-config';
import { requireUserId } from '@/lib/auth-session';
import { screenshotStories } from '@/mock/screenshot-data';
import { supabase } from './supabase';

const STORY_MEDIA_BUCKET = 'story-media';

export async function fetchStories() {
  if (isScreenshotMode) {
    return screenshotStories;
  }

  const { data, error } = await supabase
    .from('stories')
    .select('*, profiles(full_name, avatar_path)')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) throw error;

  const stories = data as any[];

  // Resolve media URLs
  const resolved = await Promise.all(
    stories.map(async (story) => {
      const { data: urlData } = await supabase.storage
        .from(story.image_bucket)
        .createSignedUrl(story.image_path, 60 * 60);

      return {
        ...story,
        image_url: urlData?.signedUrl,
      } as Story;
    })
  );

  return resolved;
}

export async function createStory(asset: ImagePicker.ImagePickerAsset) {
  const userId = await requireUserId();
  const extension = getExtensionFromAsset(asset);
  const objectPath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const fileArrayBuffer = await readAssetArrayBuffer(asset);

  const { error: uploadError } = await supabase.storage
    .from(STORY_MEDIA_BUCKET)
    .upload(objectPath, fileArrayBuffer, {
      contentType: asset.mimeType ?? 'image/jpeg',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { error: insertError } = await supabase.from('stories').insert({
    user_id: userId,
    image_path: objectPath,
    image_bucket: STORY_MEDIA_BUCKET,
  });

  if (insertError) throw insertError;
}

export function subscribeToStories(onChange: () => void) {
  const channel = supabase
    .channel('stories-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, onChange)
    .subscribe();

  return channel;
}
