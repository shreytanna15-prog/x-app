import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/constants/theme";
import {
  clampCropBox,
  createInitialCropBox,
  cropBoxToImageRect,
  cropImageUri,
  getContainedImageLayout,
  moveCropBox,
  resizeCropBoxFromCorner,
  resolveImageDimensions,
  type CropBox,
  type ImageLayout,
} from "@/lib/image-crop";

type ChatImageCropModalProps = {
  visible: boolean;
  asset: ImagePickerAsset | null;
  onClose: () => void;
  onCropped: (asset: ImagePickerAsset) => void;
};

type Corner = "tl" | "tr" | "bl" | "br";

const HANDLE_SIZE = 44;

export function ChatImageCropModal({
  visible,
  asset,
  onClose,
  onCropped,
}: ChatImageCropModalProps) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [imageWidth, setImageWidth] = useState(0);
  const [imageHeight, setImageHeight] = useState(0);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [cropBox, setCropBox] = useState<CropBox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  const imageLayout = useMemo<ImageLayout | null>(() => {
    if (!imageWidth || !imageHeight || !stageSize.width || !stageSize.height) {
      return null;
    }

    return getContainedImageLayout(
      imageWidth,
      imageHeight,
      stageSize.width,
      stageSize.height,
    );
  }, [imageWidth, imageHeight, stageSize]);

  const cropBoxRef = useRef(cropBox);
  const imageLayoutRef = useRef<ImageLayout | null>(imageLayout);
  const gestureStartRef = useRef<CropBox | null>(null);

  cropBoxRef.current = cropBox;
  imageLayoutRef.current = imageLayout;

  const resetCrop = useCallback((layout: ImageLayout) => {
    setCropBox(createInitialCropBox(layout));
  }, []);

  const finalizeCropBox = useCallback(() => {
    const layout = imageLayoutRef.current;
    const current = cropBoxRef.current;

    if (layout && current) {
      setCropBox(clampCropBox(current, layout));
    }
  }, []);

  const loadDimensions = useCallback(async () => {
    if (!asset?.uri) {
      return;
    }

    setLoading(true);
    setError(null);
    setInitialized(false);

    try {
      const { width, height } = await resolveImageDimensions(
        asset.uri,
        asset.width,
        asset.height,
      );
      setImageWidth(width);
      setImageHeight(height);
    } catch {
      setError("Unable to load this photo for cropping.");
    } finally {
      setLoading(false);
    }
  }, [asset]);

  useEffect(() => {
    if (visible && asset) {
      void loadDimensions();
    }
  }, [visible, asset, loadDimensions]);

  useEffect(() => {
    if (imageLayout && !initialized) {
      resetCrop(imageLayout);
      setInitialized(true);
    }
  }, [imageLayout, initialized, resetCrop]);

  function handleStageLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setStageSize({ width, height });
  }

  const moveResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          gestureStartRef.current = cropBoxRef.current;
        },
        onPanResponderMove: (_, gestureState) => {
          const start = gestureStartRef.current;
          const layout = imageLayoutRef.current;

          if (!start || !layout) {
            return;
          }

          setCropBox(
            moveCropBox(start, gestureState.dx, gestureState.dy, layout),
          );
        },
        onPanResponderRelease: finalizeCropBox,
        onPanResponderTerminate: finalizeCropBox,
      }),
    [finalizeCropBox],
  );

  const cornerResponders = useMemo(
    () =>
      (["tl", "tr", "bl", "br"] as Corner[]).reduce(
        (responders, corner) => {
          responders[corner] = PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onStartShouldSetPanResponderCapture: () => true,
            onMoveShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponderCapture: () => true,
            onPanResponderGrant: () => {
              gestureStartRef.current = cropBoxRef.current;
            },
            onPanResponderMove: (_, gestureState) => {
              const start = gestureStartRef.current;
              const layout = imageLayoutRef.current;

              if (!start || !layout) {
                return;
              }

              setCropBox(
                resizeCropBoxFromCorner(
                  start,
                  corner,
                  gestureState.dx,
                  gestureState.dy,
                  layout,
                ),
              );
            },
            onPanResponderRelease: finalizeCropBox,
            onPanResponderTerminate: finalizeCropBox,
          });

          return responders;
        },
        {} as Record<Corner, ReturnType<typeof PanResponder.create>>,
      ),
    [finalizeCropBox],
  );

  async function handleApplyCrop() {
    if (!asset?.uri || !imageLayout || !cropBox || !imageWidth || !imageHeight) {
      return;
    }

    setApplying(true);

    try {
      const rect = cropBoxToImageRect(
        cropBox,
        imageLayout,
        imageWidth,
        imageHeight,
      );
      const result = await cropImageUri(asset.uri, rect);

      onCropped({
        ...asset,
        uri: result.uri,
        width: result.width,
        height: result.height,
        mimeType: "image/jpeg",
        fileName: asset.fileName ?? `cropped-${Date.now()}.jpg`,
      });
      onClose();
    } catch {
      setError("Unable to crop this photo. Please try again.");
    } finally {
      setApplying(false);
    }
  }

  function handleReset() {
    if (imageLayout) {
      resetCrop(imageLayout);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View
          style={[styles.header, { paddingTop: insets.top + theme.spacing.sm }]}
        >
          <Pressable
            onPress={onClose}
            disabled={applying}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>Crop photo</Text>
            <Text style={styles.headerSubtitle}>
              Drag corners or move the frame
            </Text>
          </View>
          <Pressable
            onPress={handleReset}
            disabled={applying || loading}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="refresh" size={20} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.cropStage} onLayout={handleStageLayout}>
          {loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={theme.colors.accent} />
            </View>
          ) : error ? (
            <View style={styles.loadingState}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : asset && imageLayout && cropBox ? (
            <>
              <Image
                source={asset.uri}
                style={[
                  styles.image,
                  {
                    left: imageLayout.x,
                    top: imageLayout.y,
                    width: imageLayout.width,
                    height: imageLayout.height,
                  },
                ]}
                contentFit="fill"
              />

              <View
                pointerEvents="none"
                style={[styles.overlayTop, { height: cropBox.y }]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.overlayLeft,
                  {
                    top: cropBox.y,
                    width: cropBox.x,
                    height: cropBox.height,
                  },
                ]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.overlayRight,
                  {
                    top: cropBox.y,
                    left: cropBox.x + cropBox.width,
                    height: cropBox.height,
                  },
                ]}
              />
              <View
                pointerEvents="none"
                style={[styles.overlayBottom, { top: cropBox.y + cropBox.height }]}
              />

              <View
                {...moveResponder.panHandlers}
                style={[
                  styles.cropFrame,
                  {
                    left: cropBox.x,
                    top: cropBox.y,
                    width: cropBox.width,
                    height: cropBox.height,
                  },
                ]}
              >
                <View pointerEvents="none" style={styles.gridLineVerticalLeft} />
                <View pointerEvents="none" style={styles.gridLineVerticalRight} />
                <View pointerEvents="none" style={styles.gridLineHorizontalTop} />
                <View
                  pointerEvents="none"
                  style={styles.gridLineHorizontalBottom}
                />
              </View>

              {(["tl", "tr", "bl", "br"] as Corner[]).map((corner) => (
                <View
                  key={corner}
                  {...cornerResponders[corner].panHandlers}
                  style={[
                    styles.handle,
                    corner === "tl" && {
                      left: cropBox.x - HANDLE_SIZE / 2,
                      top: cropBox.y - HANDLE_SIZE / 2,
                    },
                    corner === "tr" && {
                      left: cropBox.x + cropBox.width - HANDLE_SIZE / 2,
                      top: cropBox.y - HANDLE_SIZE / 2,
                    },
                    corner === "bl" && {
                      left: cropBox.x - HANDLE_SIZE / 2,
                      top: cropBox.y + cropBox.height - HANDLE_SIZE / 2,
                    },
                    corner === "br" && {
                      left: cropBox.x + cropBox.width - HANDLE_SIZE / 2,
                      top: cropBox.y + cropBox.height - HANDLE_SIZE / 2,
                    },
                  ]}
                >
                  <View style={styles.handleDot} />
                </View>
              ))}
            </>
          ) : null}
        </View>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, theme.spacing.lg) },
          ]}
        >
          <Pressable
            onPress={() => void handleApplyCrop()}
            disabled={applying || loading || !!error || !cropBox}
            style={({ pressed }) => [
              styles.applyButton,
              (pressed || applying) && styles.pressed,
              (applying || loading || !!error || !cropBox) && styles.disabled,
            ]}
          >
            {applying ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <>
                <Ionicons
                  name="checkmark"
                  size={20}
                  color={theme.colors.white}
                />
                <Text style={styles.applyLabel}>Apply crop</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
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
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    gap: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  headerText: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  headerTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  headerSubtitle: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  cropStage: {
    flex: 1,
    backgroundColor: "#050505",
    overflow: "hidden",
  },
  image: {
    position: "absolute",
  },
  overlayTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  overlayLeft: {
    position: "absolute",
    left: 0,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  overlayRight: {
    position: "absolute",
    right: 0,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  overlayBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  cropFrame: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.92)",
    zIndex: 2,
  },
  gridLineVerticalLeft: {
    position: "absolute",
    left: "33.33%",
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  gridLineVerticalRight: {
    position: "absolute",
    left: "66.66%",
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  gridLineHorizontalTop: {
    top: "33.33%",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    position: "absolute",
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  gridLineHorizontalBottom: {
    top: "66.66%",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    position: "absolute",
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  handle: {
    position: "absolute",
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  handleDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.colors.white,
    borderWidth: 3,
    borderColor: theme.colors.accent,
  },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing.lg,
  },
  errorText: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
    textAlign: "center",
  },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  applyButton: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  applyLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  pressed: {
    opacity: 0.88,
  },
  disabled: {
    opacity: 0.5,
  },
});
