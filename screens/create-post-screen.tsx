import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Avatar } from "@/components/avatar";
import { ScreenShell } from "@/components/screen-shell";
import { theme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { createPostsWithImages, pickPostImages } from "@/lib/posts";
import { currentUserId, usersById } from "@/mock/data";

const MAX_CHARACTERS = 280;
const MAX_IMAGES = 6;

export default function CreatePostScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const currentUser = usersById[currentUserId];
  const viewer = {
    avatar: profile?.avatar_path ?? currentUser.avatar,
    name: profile?.full_name ?? currentUser.name,
  };
  const [draft, setDraft] = useState("");
  const [selectedImages, setSelectedImages] = useState<ImagePickerAsset[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPickingImage, setIsPickingImage] = useState(false);

  const remaining = MAX_CHARACTERS - draft.length;
  const canPost = draft.trim().length > 0 || selectedImages.length > 0;

  const handlePickImages = async () => {
    const slotsLeft = MAX_IMAGES - selectedImages.length;

    if (slotsLeft <= 0) {
      Alert.alert(
        "Limit reached",
        `You can attach up to ${MAX_IMAGES} photos per post.`,
      );
      return;
    }

    setIsPickingImage(true);

    try {
      const assets = await pickPostImages(slotsLeft);

      if (assets.length) {
        setSelectedImages((previous) => {
          const merged = [...previous, ...assets];
          const uniqueByUri = merged.filter(
            (asset, index, list) =>
              list.findIndex((candidate) => candidate.uri === asset.uri) ===
              index,
          );
          return uniqueByUri.slice(0, MAX_IMAGES);
        });
      }
    } catch (error) {
      Alert.alert(
        "Image unavailable",
        error instanceof Error ? error.message : "Unable to open your photos.",
      );
    } finally {
      setIsPickingImage(false);
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setSelectedImages((previous) =>
      previous.filter((_, index) => index !== indexToRemove),
    );
  };

  const handleSubmit = async () => {
    if (!canPost || isSubmitting) {
      return;
    }

    setIsSubmitting(true);

    try {
      await createPostsWithImages({
        content: draft,
        imageAssets: selectedImages,
      });

      setDraft("");
      setSelectedImages([]);
      router.back();
    } catch (error) {
      Alert.alert(
        "Post failed",
        error instanceof Error ? error.message : "Unable to publish your post.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenShell edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.select({ ios: "padding", default: undefined })}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>

          <Pressable
            disabled={!canPost || isSubmitting}
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.postButton,
              (!canPost || isSubmitting) && styles.postButtonDisabled,
              pressed && canPost && !isSubmitting && styles.pressed,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={theme.colors.white} />
            ) : (
              <Text style={styles.postButtonLabel}>Post</Text>
            )}
          </Pressable>
        </View>

        {/* Main Content Area */}
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.composerRow}>
            {/* Avatar Column */}
            <View style={styles.avatarColumn}>
              <Avatar uri={viewer.avatar} label={viewer.name} size={42} />
            </View>

            {/* Input & Media Column */}
            <View style={styles.contentColumn}>
              {/* Audience Pill */}
              <View style={styles.audiencePill}>
                <Ionicons
                  name="earth-outline"
                  size={13}
                  color={theme.colors.accent}
                />
                <Text style={styles.audienceText}>Everyone can reply</Text>
              </View>

              {/* Long Outlineless Input */}
              <TextInput
                autoFocus
                multiline
                scrollEnabled={false}
                value={draft}
                onChangeText={(text) => setDraft(text.slice(0, MAX_CHARACTERS))}
                placeholder="What's happening?"
                placeholderTextColor={theme.colors.textSecondary}
                style={styles.input}
                textAlignVertical="top"
              />

              {/* Attached Images (only rendered when images exist) */}
              {selectedImages.length > 0 && (
                <View style={styles.mediaContainer}>
                  {selectedImages.length === 1 ? (
                    <View style={styles.singleImageCard}>
                      <Image
                        source={selectedImages[0].uri}
                        contentFit="cover"
                        style={styles.singleImage}
                      />
                      <Pressable
                        onPress={() => handleRemoveImage(0)}
                        hitSlop={6}
                        style={({ pressed }) => [
                          styles.removeButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="close"
                          size={16}
                          color={theme.colors.white}
                        />
                      </Pressable>
                    </View>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.multiImageScroll}
                    >
                      {selectedImages.map((image, index) => (
                        <View
                          key={`${image.uri}-${index}`}
                          style={styles.multiImageCard}
                        >
                          <Image
                            source={image.uri}
                            contentFit="cover"
                            style={styles.multiImage}
                          />
                          <Pressable
                            onPress={() => handleRemoveImage(index)}
                            hitSlop={6}
                            style={({ pressed }) => [
                              styles.removeButton,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="close"
                              size={14}
                              color={theme.colors.white}
                            />
                          </Pressable>
                        </View>
                      ))}

                      {selectedImages.length < MAX_IMAGES && (
                        <Pressable
                          onPress={handlePickImages}
                          disabled={isPickingImage}
                          style={({ pressed }) => [
                            styles.addImageCard,
                            pressed && styles.pressed,
                          ]}
                        >
                          {isPickingImage ? (
                            <ActivityIndicator
                              size="small"
                              color={theme.colors.accent}
                            />
                          ) : (
                            <>
                              <Ionicons
                                name="add"
                                size={24}
                                color={theme.colors.accent}
                              />
                              <Text style={styles.addImageText}>Add</Text>
                            </>
                          )}
                        </Pressable>
                      )}
                    </ScrollView>
                  )}
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        {/* Bottom Attachment Bar */}
        <View style={styles.toolbar}>
          <View style={styles.toolbarLeft}>
            {/* Attachment Symbol for Photos */}
            <Pressable
              onPress={handlePickImages}
              disabled={isSubmitting || isPickingImage}
              hitSlop={8}
              style={({ pressed }) => [
                styles.attachmentIconButton,
                pressed && styles.pressed,
              ]}
            >
              {isPickingImage ? (
                <ActivityIndicator size="small" color={theme.colors.accent} />
              ) : (
                <Ionicons
                  name="images-outline"
                  size={24}
                  color={theme.colors.accent}
                />
              )}
            </Pressable>

            {/* Paperclip Attachment Symbol */}
            <Pressable
              onPress={handlePickImages}
              disabled={isSubmitting || isPickingImage}
              hitSlop={8}
              style={({ pressed }) => [
                styles.attachmentIconButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="attach-outline"
                size={24}
                color={theme.colors.accent}
              />
            </Pressable>

            {/* Photo count indicator */}
            {selectedImages.length > 0 && (
              <View style={styles.imageCountPill}>
                <Ionicons
                  name="image"
                  size={12}
                  color={theme.colors.accent}
                />
                <Text style={styles.imageCountText}>
                  {selectedImages.length}/{MAX_IMAGES}
                </Text>
              </View>
            )}
          </View>

          {/* Character counter */}
          <View style={styles.counterWrap}>
            <Text
              style={[
                styles.counterText,
                remaining <= 25 && styles.counterWarning,
                remaining <= 10 && styles.counterDanger,
              ]}
            >
              {remaining}
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </ScreenShell>
  );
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
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  headerButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
  },
  postButton: {
    minWidth: 74,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  postButtonDisabled: {
    backgroundColor: theme.colors.accentSoft,
    opacity: 0.6,
  },
  postButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
    fontWeight: "700",
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  avatarColumn: {
    paddingTop: 2,
  },
  contentColumn: {
    flex: 1,
  },
  audiencePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: "rgba(29, 155, 240, 0.3)",
    backgroundColor: "rgba(29, 155, 240, 0.08)",
    marginBottom: 8,
  },
  audienceText: {
    ...theme.typeScale.caption,
    color: theme.colors.accent,
    fontWeight: "600",
  },
  input: {
    fontSize: 18,
    lineHeight: 25,
    color: theme.colors.text,
    minHeight: 140,
    paddingTop: 0,
    paddingBottom: 16,
    paddingHorizontal: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  mediaContainer: {
    marginTop: 6,
    marginBottom: 12,
  },
  singleImageCard: {
    width: "100%",
    height: 240,
    borderRadius: theme.radius.md,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceAlt,
  },
  singleImage: {
    width: "100%",
    height: "100%",
  },
  multiImageScroll: {
    gap: 10,
    paddingVertical: 2,
  },
  multiImageCard: {
    width: 170,
    height: 180,
    borderRadius: theme.radius.md,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceAlt,
  },
  multiImage: {
    width: "100%",
    height: "100%",
  },
  addImageCard: {
    width: 110,
    height: 180,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surfaceAlt,
    gap: 4,
  },
  addImageText: {
    ...theme.typeScale.caption,
    color: theme.colors.accent,
    fontWeight: "600",
  },
  removeButton: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  toolbarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  attachmentIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  imageCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.pill,
    backgroundColor: "rgba(29, 155, 240, 0.12)",
  },
  imageCountText: {
    ...theme.typeScale.caption,
    color: theme.colors.accent,
    fontWeight: "700",
  },
  counterWrap: {
    minWidth: 32,
    alignItems: "flex-end",
  },
  counterText: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    fontWeight: "600",
  },
  counterWarning: {
    color: theme.colors.warning,
  },
  counterDanger: {
    color: theme.colors.danger,
  },
  pressed: {
    opacity: 0.72,
  },
});
