import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScreenHeader } from '@/components/screen-header';
import { ScreenShell } from '@/components/screen-shell';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/error-message';

const DELETE_CONFIRM_WORD = 'DELETE';

function describeLoginMethods(providers: string[] | undefined) {
  const labels = (providers ?? []).map((provider) =>
    provider === 'google' ? 'Google' : provider === 'email' ? 'Email and password' : provider,
  );

  return labels.length ? labels.join(' + ') : 'Email and password';
}

export default function SettingsScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    setFeedback(null);

    try {
      await signOut();
    } catch (error) {
      setFeedback(getErrorMessage(error, 'Unable to sign out right now.'));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <ScreenShell>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.group}>
          <View style={styles.infoRow}>
            <Ionicons name="mail-outline" size={18} color={theme.colors.textSecondary} />
            <View style={styles.infoText}>
              <Text style={styles.rowLabel}>{session?.user.email ?? 'No email'}</Text>
              <Text style={styles.rowHint}>
                Signed in with {describeLoginMethods(session?.user.providers)}
              </Text>
            </View>
          </View>
          <SettingsRow
            icon="person-outline"
            label="Edit profile"
            onPress={() => router.push('/edit-profile' as never)}
          />
        </View>

        <Text style={styles.sectionTitle}>Legal</Text>
        <View style={styles.group}>
          <SettingsRow
            icon="shield-checkmark-outline"
            label="Privacy Policy"
            onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)}
          />
          <SettingsRow
            icon="document-text-outline"
            label="Terms of Service"
            onPress={() => void WebBrowser.openBrowserAsync(TERMS_URL)}
          />
        </View>

        <View style={styles.group}>
          <SettingsRow
            icon="log-out-outline"
            label="Sign out"
            onPress={handleSignOut}
            busy={signingOut}
          />
          <SettingsRow
            icon="trash-outline"
            label="Delete account"
            destructive
            onPress={() => setDeleteOpen(true)}
          />
        </View>

        {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
      </ScrollView>

      <DeleteAccountModal visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </ScreenShell>
  );
}

function SettingsRow({
  icon,
  label,
  onPress,
  destructive = false,
  busy = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  busy?: boolean;
}) {
  const color = destructive ? theme.colors.danger : theme.colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Ionicons name={icon} size={18} color={destructive ? color : theme.colors.textSecondary} />
      <Text style={[styles.rowLabel, styles.rowLabelFlex, { color }]}>{label}</Text>
      {busy ? (
        <ActivityIndicator size="small" color={theme.colors.textSecondary} />
      ) : (
        <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
      )}
    </Pressable>
  );
}

function DeleteAccountModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { deleteAccount } = useAuth();
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canDelete = confirmText.trim() === DELETE_CONFIRM_WORD && !deleting;

  function handleClose() {
    if (deleting) {
      return;
    }

    setConfirmText('');
    setError(null);
    onClose();
  }

  async function handleDelete() {
    if (!canDelete) {
      return;
    }

    setDeleting(true);
    setError(null);

    try {
      await deleteAccount();
      // Signing out sends the user back to the sign-in screen.
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Could not delete your account. Please try again.'));
      setDeleting(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Delete your account?</Text>
          <Text style={styles.modalBody}>
            This permanently deletes your profile, posts, comments, likes, stories, followers,
            chats and messages, voice spaces and uploaded media. This cannot be undone.
          </Text>
          <Text style={styles.modalBody}>
            Type <Text style={styles.modalStrong}>{DELETE_CONFIRM_WORD}</Text> to confirm.
          </Text>
          <TextInput
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!deleting}
            placeholder={DELETE_CONFIRM_WORD}
            placeholderTextColor={theme.colors.textMuted}
            keyboardAppearance="dark"
            style={styles.modalInput}
          />

          {error ? <Text style={styles.feedback}>{error}</Text> : null}

          <View style={styles.modalActions}>
            <Pressable
              onPress={handleClose}
              disabled={deleting}
              style={({ pressed }) => [styles.modalButton, pressed && styles.pressed]}>
              <Text style={styles.modalButtonLabel}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleDelete}
              disabled={!canDelete}
              style={({ pressed }) => [
                styles.modalButton,
                styles.modalDeleteButton,
                !canDelete && styles.buttonDisabled,
                pressed && canDelete && styles.pressed,
              ]}>
              {deleting ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Text style={[styles.modalButtonLabel, styles.modalDeleteLabel]}>Delete</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.sm,
  },
  sectionTitle: {
    ...theme.typeScale.caption,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    marginTop: theme.spacing.md,
  },
  group: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    overflow: 'hidden',
    marginTop: theme.spacing.xs,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  infoText: {
    flex: 1,
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  rowLabel: {
    ...theme.typeScale.body,
    color: theme.colors.text,
  },
  rowLabelFlex: {
    flex: 1,
  },
  rowHint: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  feedback: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
  },
  pressed: {
    opacity: 0.82,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: theme.colors.overlay,
    padding: theme.spacing.lg,
  },
  modalCard: {
    gap: theme.spacing.sm,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
  },
  modalTitle: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  modalBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
  },
  modalStrong: {
    fontWeight: '700',
    color: theme.colors.text,
  },
  modalInput: {
    ...theme.typeScale.body,
    color: theme.colors.text,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 12,
  },
  modalActions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  modalButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  modalDeleteButton: {
    backgroundColor: theme.colors.danger,
    borderColor: theme.colors.danger,
  },
  modalButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  modalDeleteLabel: {
    color: theme.colors.white,
  },
});
