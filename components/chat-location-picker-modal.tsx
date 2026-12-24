import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/constants/theme";
import type { ChatLocationPayload } from "@/lib/chat-location";

type ChatLocationPickerModalProps = {
  visible: boolean;
  onClose: () => void;
  onSend: (coords: ChatLocationPayload) => void | Promise<void>;
  sending?: boolean;
};

function formatAddress(place: Location.LocationGeocodedAddress) {
  const parts = [
    place.name,
    place.street,
    place.district,
    place.city,
    place.region,
    place.country,
  ].filter(Boolean);

  return [...new Set(parts)].join(", ");
}

export function ChatLocationPickerModal({
  visible,
  onClose,
  onSend,
  sending = false,
}: ChatLocationPickerModalProps) {
  const insets = useSafeAreaInsets();
  const geocodeRequestRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<ChatLocationPayload | null>(null);

  const loadCurrentLocation = useCallback(async () => {
    const requestId = ++geocodeRequestRef.current;
    setLoading(true);
    setError(null);
    setLocation(null);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (!permission.granted) {
        throw new Error("Location access is required to share your position.");
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = position.coords;

      let label = "Current location";
      let address: string | undefined;

      try {
        const results = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });

        if (requestId !== geocodeRequestRef.current) {
          return;
        }

        const place = results[0];

        if (place) {
          label = place.name ?? place.street ?? place.city ?? "Current location";
          address = formatAddress(place);
        }
      } catch {
        // Keep coordinate fallback when reverse geocoding fails.
      }

      if (requestId !== geocodeRequestRef.current) {
        return;
      }

      setLocation({
        latitude,
        longitude,
        label,
        address,
      });
    } catch (loadError) {
      if (requestId !== geocodeRequestRef.current) {
        return;
      }

      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to get your current location.",
      );
    } finally {
      if (requestId === geocodeRequestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (visible) {
      void loadCurrentLocation();
    } else {
      geocodeRequestRef.current += 1;
      setLoading(true);
      setError(null);
      setLocation(null);
    }
  }, [visible, loadCurrentLocation]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View
          style={[styles.header, { paddingTop: insets.top + theme.spacing.sm }]}
        >
          <Pressable
            onPress={onClose}
            disabled={sending}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>Send location</Text>
            <Text style={styles.headerSubtitle}>Share where you are right now</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.content}>
          {loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={theme.colors.accent} />
              <Text style={styles.loadingLabel}>Getting your location...</Text>
            </View>
          ) : location ? (
            <View style={styles.previewCard}>
              <View style={styles.previewIconWrap}>
                <Ionicons name="location" size={28} color={theme.colors.accent} />
              </View>
              <View style={styles.previewText}>
                <Text numberOfLines={1} style={styles.previewTitle}>
                  {location.label}
                </Text>
                {location.address ? (
                  <Text numberOfLines={3} style={styles.previewAddress}>
                    {location.address}
                  </Text>
                ) : null}
                <Text style={styles.previewCoords}>
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.errorState}>
              <Ionicons
                name="location-outline"
                size={42}
                color={theme.colors.textMuted}
              />
              <Text style={styles.errorTitle}>Location unavailable</Text>
              <Text style={styles.errorText}>
                {error ?? "We could not read your current location."}
              </Text>
              <Pressable
                onPress={() => void loadCurrentLocation()}
                disabled={sending}
                style={({ pressed }) => [
                  styles.retryButton,
                  pressed && styles.pressed,
                  sending && styles.disabled,
                ]}
              >
                <Text style={styles.retryLabel}>Try again</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, theme.spacing.lg) },
          ]}
        >
          <Pressable
            disabled={!location || sending || loading}
            onPress={() => {
              if (!location) {
                return;
              }

              void onSend(location);
            }}
            style={({ pressed }) => [
              styles.sendButton,
              (pressed || sending) && styles.sendButtonPressed,
              (!location || sending || loading) && styles.sendButtonDisabled,
            ]}
          >
            {sending ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <>
                <Ionicons
                  name="paper-plane"
                  size={18}
                  color={theme.colors.white}
                />
                <Text style={styles.sendLabel}>Send location</Text>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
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
  headerSpacer: {
    width: 40,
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
  content: {
    flex: 1,
    padding: theme.spacing.lg,
    justifyContent: "center",
  },
  loadingState: {
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.sm,
  },
  loadingLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  previewCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  previewIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.accentSoft,
  },
  previewText: {
    flex: 1,
    gap: 4,
  },
  previewTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  previewAddress: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
  },
  previewCoords: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  errorState: {
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  errorTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  errorText: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  retryButton: {
    marginTop: theme.spacing.sm,
    minHeight: 44,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  retryLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.accent,
  },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  sendButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    minHeight: 52,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  sendButtonPressed: {
    opacity: 0.88,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.5,
  },
});
