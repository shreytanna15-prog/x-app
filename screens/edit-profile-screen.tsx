import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';

import { FormField } from '@/components/form-field';
import { ScreenHeader } from '@/components/screen-header';
import { ScreenShell } from '@/components/screen-shell';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/error-message';
import { USERNAME_MAX_LENGTH } from '@/lib/username';

const BIO_MAX_LENGTH = 160;

export default function EditProfileScreen() {
  const router = useRouter();
  const { profile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setFeedback(null);

    try {
      await updateProfile({ fullName, username, bio });
      router.back();
    } catch (error) {
      setFeedback(getErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <ScreenShell>
      <ScreenHeader
        title="Edit profile"
        right={
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}>
            {saving ? (
              <ActivityIndicator size="small" color={theme.colors.white} />
            ) : (
              <Text style={styles.saveLabel}>Save</Text>
            )}
          </Pressable>
        }
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <FormField
            label="Full name"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            autoCorrect={false}
            textContentType="name"
          />
          <FormField
            label="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="username"
            maxLength={USERNAME_MAX_LENGTH + 1}
            hint="Letters, numbers and underscores."
          />
          <FormField
            label="Bio"
            value={bio}
            onChangeText={setBio}
            multiline
            maxLength={BIO_MAX_LENGTH}
            placeholder="Tell people a little about yourself"
            hint={`${bio.length}/${BIO_MAX_LENGTH}`}
            style={styles.bioInput}
          />

          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  bioInput: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  saveButton: {
    minWidth: 64,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.md,
  },
  saveLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  feedback: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
  },
  pressed: {
    opacity: 0.82,
  },
});
